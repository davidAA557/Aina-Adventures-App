import { useState, useRef, useCallback, useEffect } from "react";
import { Platform } from "react-native";
import { apiRequest } from "@/lib/query-client";
import type { XaiVoice } from "@/constants/guides";

export type VoiceStatus = "idle" | "connecting" | "active" | "recording" | "processing" | "error";

interface VoiceTranscript {
  id: string;
  role: "user" | "assistant";
  text: string;
  interrupted?: boolean;
}

interface UseVoiceAgentOptions {
  guideId: string;
  guideName: string;
  voice: XaiVoice;
  systemPrompt: string;
}

function audioToBase64(int16Array: Int16Array): string {
  const bytes = new Uint8Array(int16Array.buffer, int16Array.byteOffset, int16Array.byteLength);
  const CHUNK = 0x2000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK) {
    parts.push(String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK))));
  }
  return btoa(parts.join(""));
}

export function useVoiceAgent({ guideId, guideName, voice, systemPrompt }: UseVoiceAgentOptions) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [transcripts, setTranscripts] = useState<VoiceTranscript[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const intentionalDisconnectRef = useRef(false);
  const currentResponseIdRef = useRef<string | null>(null);
  const currentTranscriptRef = useRef("");

  // Web-only refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextPlayTimeRef = useRef(0);
  const queuedSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);

  // Native-only refs
  const nativeRecordingRef = useRef<any>(null);
  const nativeSoundRef = useRef<any>(null);
  const pcmChunksRef = useRef<string[]>([]);

  const isNative = Platform.OS !== "web";

  // --- Web audio playback ---
  const playPcmChunkWeb = useCallback((base64: string) => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    const raw = atob(base64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const int16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;
    const buf = ctx.createBuffer(1, float32.length, 24000);
    buf.getChannelData(0).set(float32);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    const now = ctx.currentTime;
    const startAt = Math.max(now, nextPlayTimeRef.current);
    src.start(startAt);
    nextPlayTimeRef.current = startAt + buf.duration;
    queuedSourcesRef.current.push(src);
    src.onended = () => {
      const idx = queuedSourcesRef.current.indexOf(src);
      if (idx !== -1) queuedSourcesRef.current.splice(idx, 1);
    };
  }, []);

  const interruptPlaybackWeb = useCallback(() => {
    for (const src of queuedSourcesRef.current) {
      try { src.stop(); } catch {}
    }
    queuedSourcesRef.current.length = 0;
    nextPlayTimeRef.current = 0;
  }, []);

  // --- Native audio playback ---
  const playPcmChunkNative = useCallback((base64: string) => {
    pcmChunksRef.current.push(base64);
  }, []);

  const playAccumulatedAudioNative = useCallback(async () => {
    if (pcmChunksRef.current.length === 0) return;
    try {
      const { Audio } = await import("expo-av");
      const FileSystem = (await import("expo-file-system")).default;

      const allChunks = pcmChunksRef.current;
      pcmChunksRef.current = [];

      let totalLength = 0;
      const decoded: Uint8Array[] = [];
      for (const chunk of allChunks) {
        const raw = atob(chunk);
        const bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        decoded.push(bytes);
        totalLength += bytes.length;
      }

      const pcmData = new Uint8Array(totalLength);
      let offset = 0;
      for (const d of decoded) {
        pcmData.set(d, offset);
        offset += d.length;
      }

      const wavHeader = createWavHeader(pcmData.length, 24000, 1, 16);
      const wavData = new Uint8Array(wavHeader.length + pcmData.length);
      wavData.set(wavHeader, 0);
      wavData.set(pcmData, wavHeader.length);

      const CHUNK_SIZE = 0x2000;
      const wavParts: string[] = [];
      for (let i = 0; i < wavData.length; i += CHUNK_SIZE) {
        wavParts.push(String.fromCharCode.apply(null, Array.from(wavData.subarray(i, i + CHUNK_SIZE))));
      }
      const wavBase64 = btoa(wavParts.join(""));

      const filePath = FileSystem.cacheDirectory + "voice_response_" + Date.now() + ".wav";
      await FileSystem.writeAsStringAsync(filePath, wavBase64, {
        encoding: FileSystem.EncodingType.Base64,
      });

      if (nativeSoundRef.current) {
        try { await nativeSoundRef.current.unloadAsync(); } catch {}
      }

      const { sound } = await Audio.Sound.createAsync(
        { uri: filePath },
        { shouldPlay: true, volume: 1.0 }
      );
      nativeSoundRef.current = sound;
      sound.setOnPlaybackStatusUpdate((s: any) => {
        if (s.didJustFinish) {
          sound.unloadAsync().catch(() => {});
          nativeSoundRef.current = null;
        }
      });
    } catch (err: any) {
      console.error("Native playback error:", err.message);
    }
  }, []);

  const interruptPlaybackNative = useCallback(async () => {
    pcmChunksRef.current = [];
    if (nativeSoundRef.current) {
      try { await nativeSoundRef.current.stopAsync(); } catch {}
      try { await nativeSoundRef.current.unloadAsync(); } catch {}
      nativeSoundRef.current = null;
    }
  }, []);

  // --- Mic level monitor (web only) ---
  const startMicLevelMonitor = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const data = new Uint8Array(analyser.fftSize);
    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      setMicLevel(Math.sqrt(sum / data.length));
      animFrameRef.current = requestAnimationFrame(tick);
    };
    tick();
  }, []);

  // --- WebSocket message handler ---
  const handleWsMessage = useCallback((event: MessageEvent) => {
    const msg = JSON.parse(event.data);
    switch (msg.type) {
      case "input_audio_buffer.speech_started":
        if (!isNative) {
          interruptPlaybackWeb();
        } else {
          interruptPlaybackNative();
        }
        wsRef.current?.send(JSON.stringify({ type: "response.cancel" }));
        if (currentResponseIdRef.current) {
          setTranscripts((prev) =>
            prev.map((t) =>
              t.id === currentResponseIdRef.current ? { ...t, interrupted: true } : t
            )
          );
          currentResponseIdRef.current = null;
          currentTranscriptRef.current = "";
        }
        break;

      case "conversation.item.input_audio_transcription.completed":
        if (msg.transcript?.trim()) {
          const id = Date.now().toString(36) + "-u";
          setTranscripts((prev) => [...prev, { id, role: "user", text: msg.transcript.trim() }]);
        }
        break;

      case "response.created":
        currentResponseIdRef.current = msg.response?.id || Date.now().toString(36) + "-a";
        currentTranscriptRef.current = "";
        pcmChunksRef.current = [];
        setTranscripts((prev) => [
          ...prev,
          { id: currentResponseIdRef.current!, role: "assistant", text: "" },
        ]);
        break;

      case "response.output_audio.delta":
        if (msg.delta) {
          if (!isNative) {
            playPcmChunkWeb(msg.delta);
          } else {
            playPcmChunkNative(msg.delta);
          }
        }
        break;

      case "response.output_audio_transcript.delta":
        if (msg.delta && currentResponseIdRef.current) {
          currentTranscriptRef.current += msg.delta;
          const rid = currentResponseIdRef.current;
          const fullText = currentTranscriptRef.current;
          setTranscripts((prev) =>
            prev.map((t) => (t.id === rid ? { ...t, text: fullText } : t))
          );
        }
        break;

      case "response.done":
        currentResponseIdRef.current = null;
        currentTranscriptRef.current = "";
        if (isNative) {
          playAccumulatedAudioNative();
          setStatus("active");
        }
        break;

      case "error":
        console.error("Voice API error:", msg.code, msg.message);
        setError(msg.message || "Voice session error");
        break;
    }
  }, [isNative, playPcmChunkWeb, playPcmChunkNative, interruptPlaybackWeb, interruptPlaybackNative, playAccumulatedAudioNative]);

  // --- Setup WebSocket ---
  const setupWebSocket = useCallback(async (token: string): Promise<WebSocket> => {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket("wss://api.x.ai/v1/realtime", [
        `xai-client-secret.${token}`,
      ]);

      const timeout = setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) {
          ws.close();
          reject(new Error("Connection timed out"));
        }
      }, 10000);

      ws.onopen = () => {
        clearTimeout(timeout);
        ws.send(JSON.stringify({
          type: "session.update",
          session: {
            voice,
            instructions: systemPrompt,
            turn_detection: isNative ? null : { type: "server_vad" },
            tools: [{ type: "web_search" }],
            input_audio_transcription: { model: "grok-2-audio" },
            audio: {
              input: { format: { type: "audio/pcm", rate: 24000 } },
              output: { format: { type: "audio/pcm", rate: 24000 } },
            },
          },
        }));
        resolve(ws);
      };

      ws.onmessage = handleWsMessage;

      ws.onerror = () => {
        clearTimeout(timeout);
        if (!intentionalDisconnectRef.current) {
          setError("Connection error");
          setStatus("error");
        }
      };

      ws.onclose = () => {
        if (!intentionalDisconnectRef.current) {
          setStatus("idle");
        }
      };
    });
  }, [voice, systemPrompt, isNative, handleWsMessage]);

  // --- Connect (web) ---
  const connectWeb = useCallback(async () => {
    setStatus("connecting");
    setError(null);
    intentionalDisconnectRef.current = false;

    try {
      const audioCtx = new AudioContext({ sampleRate: 24000 });
      if (audioCtx.state === "suspended") await audioCtx.resume();
      audioCtxRef.current = audioCtx;

      const tokenRes = await apiRequest("POST", "/api/voice/token");
      const { token } = await tokenRes.json();
      const ws = await setupWebSocket(token);
      wsRef.current = ws;

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, sampleRate: 24000 },
        });
        micStreamRef.current = stream;

        await audioCtx.audioWorklet.addModule("/pcm-processor-worklet.js");
        const source = audioCtx.createMediaStreamSource(stream);
        sourceNodeRef.current = source;

        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        analyserRef.current = analyser;
        source.connect(analyser);

        const workletNode = new AudioWorkletNode(audioCtx, "pcm-processor");
        workletNodeRef.current = workletNode;
        workletNode.port.onmessage = (event) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({
              type: "input_audio_buffer.append",
              audio: audioToBase64(event.data),
            }));
          }
        };
        source.connect(workletNode);

        setStatus("active");
        startMicLevelMonitor();

        stream.getAudioTracks()[0].addEventListener("ended", () => {
          if (!intentionalDisconnectRef.current) {
            setError("Microphone disconnected");
            disconnect();
          }
        });
      } catch (micErr: any) {
        if (micErr.name === "NotAllowedError") {
          setError("Microphone access denied — check browser permissions");
        } else if (micErr.name === "NotFoundError") {
          setError("No microphone found");
        } else {
          setError("Microphone error: " + micErr.message);
        }
        setStatus("error");
        ws.close();
      }
    } catch (err: any) {
      console.error("Voice connect error:", err);
      setError(err.message || "Failed to connect");
      setStatus("error");
    }
  }, [setupWebSocket, startMicLevelMonitor]);

  // --- Connect (native / Expo Go) ---
  const connectNative = useCallback(async () => {
    setStatus("connecting");
    setError(null);
    intentionalDisconnectRef.current = false;

    try {
      const { Audio } = await import("expo-av");
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
      });

      const { status: micStatus } = await Audio.requestPermissionsAsync();
      if (micStatus !== "granted") {
        setError("Microphone permission denied");
        setStatus("error");
        return;
      }

      const tokenRes = await apiRequest("POST", "/api/voice/token");
      const { token } = await tokenRes.json();
      const ws = await setupWebSocket(token);
      wsRef.current = ws;

      setStatus("active");
    } catch (err: any) {
      console.error("Native voice connect error:", err);
      setError(err.message || "Failed to connect");
      setStatus("error");
    }
  }, [setupWebSocket]);

  // --- Record on native ---
  const startRecording = useCallback(async () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    try {
      const { Audio } = await import("expo-av");

      await interruptPlaybackNative();

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const recording = new Audio.Recording();
      await recording.prepareToRecordAsync({
        isMeteringEnabled: true,
        android: {
          extension: ".wav",
          outputFormat: 6,
          audioEncoder: 7,
          sampleRate: 24000,
          numberOfChannels: 1,
          bitRate: 384000,
        },
        ios: {
          extension: ".wav",
          outputFormat: Audio.IOSOutputFormat?.LINEARPCM ?? 1819304813,
          audioQuality: Audio.IOSAudioQuality?.HIGH ?? 127,
          sampleRate: 24000,
          numberOfChannels: 1,
          bitRate: 384000,
          linearPCMBitDepth: 16,
          linearPCMIsBigEndian: false,
          linearPCMIsFloat: false,
        },
        web: {
          mimeType: "audio/wav",
          bitsPerSecond: 384000,
        },
      });
      await recording.startAsync();
      nativeRecordingRef.current = recording;
      setStatus("recording");

      const levelInterval = setInterval(async () => {
        if (nativeRecordingRef.current) {
          try {
            const s = await nativeRecordingRef.current.getStatusAsync();
            if (s.isRecording && s.metering !== undefined) {
              const db = s.metering;
              const level = Math.max(0, Math.min(1, (db + 60) / 60));
              setMicLevel(level);
            }
          } catch {}
        }
      }, 100);

      (recording as any)._levelInterval = levelInterval;
    } catch (err: any) {
      console.error("Start recording error:", err);
      setError("Failed to start recording");
      setStatus("active");
    }
  }, [interruptPlaybackNative]);

  const stopRecordingAndSend = useCallback(async () => {
    const recording = nativeRecordingRef.current;
    if (!recording) return;

    nativeRecordingRef.current = null;
    setMicLevel(0);
    setStatus("processing");

    if ((recording as any)._levelInterval) {
      clearInterval((recording as any)._levelInterval);
    }

    try {
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      if (!uri) throw new Error("No recording URI");

      const { Audio } = await import("expo-av");
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
      });

      const FileSystem = (await import("expo-file-system")).default;
      const fileBase64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const raw = atob(fileBase64);
      const fileBytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) fileBytes[i] = raw.charCodeAt(i);

      const headerSize = 44;
      let pcmBytes: Uint8Array;
      if (fileBytes.length > headerSize &&
          fileBytes[0] === 0x52 && fileBytes[1] === 0x49 &&
          fileBytes[2] === 0x46 && fileBytes[3] === 0x46) {
        pcmBytes = fileBytes.slice(headerSize);
      } else {
        pcmBytes = fileBytes;
      }

      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        const SEND_CHUNK = 24000;
        for (let i = 0; i < pcmBytes.length; i += SEND_CHUNK) {
          const slice = pcmBytes.subarray(i, i + SEND_CHUNK);
          const CHUNK = 0x2000;
          const parts: string[] = [];
          for (let j = 0; j < slice.length; j += CHUNK) {
            parts.push(String.fromCharCode.apply(null, Array.from(slice.subarray(j, j + CHUNK))));
          }
          const b64 = btoa(parts.join(""));
          ws.send(JSON.stringify({ type: "input_audio_buffer.append", audio: b64 }));
        }
        ws.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
        ws.send(JSON.stringify({ type: "response.create" }));
      }

      try { await FileSystem.deleteAsync(uri, { idempotent: true }); } catch {}

    } catch (err: any) {
      console.error("Stop recording error:", err);
      setError("Failed to process recording");
      setStatus("active");
    }
  }, []);

  // --- Connect ---
  const connect = useCallback(async () => {
    if (isNative) {
      await connectNative();
    } else {
      await connectWeb();
    }
  }, [isNative, connectWeb, connectNative]);

  // --- Disconnect ---
  const disconnect = useCallback(async () => {
    intentionalDisconnectRef.current = true;

    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (workletNodeRef.current) {
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }
    if (sourceNodeRef.current) {
      sourceNodeRef.current.disconnect();
      sourceNodeRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    interruptPlaybackWeb();
    await interruptPlaybackNative();

    if (nativeRecordingRef.current) {
      try { await nativeRecordingRef.current.stopAndUnloadAsync(); } catch {}
      nativeRecordingRef.current = null;
    }

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    analyserRef.current = null;
    setMicLevel(0);
    setStatus("idle");
  }, [interruptPlaybackWeb, interruptPlaybackNative]);

  useEffect(() => {
    return () => {
      intentionalDisconnectRef.current = true;
      disconnect();
    };
  }, [disconnect]);

  return {
    status,
    transcripts,
    error,
    micLevel,
    connect,
    disconnect,
    startRecording,
    stopRecordingAndSend,
    isNative,
  };
}

function createWavHeader(dataLength: number, sampleRate: number, channels: number, bitsPerSample: number): Uint8Array {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * bitsPerSample / 8, true);
  view.setUint16(32, channels * bitsPerSample / 8, true);
  view.setUint16(34, bitsPerSample, true);
  writeString(36, "data");
  view.setUint32(40, dataLength, true);
  return new Uint8Array(header);
}
