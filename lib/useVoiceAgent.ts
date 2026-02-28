import { useState, useRef, useCallback, useEffect } from "react";
import { Platform } from "react-native";
import { getApiUrl } from "@/lib/query-client";
import type { XaiVoice } from "@/constants/guides";

export type VoiceStatus = "idle" | "connecting" | "active" | "error" | "processing";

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

function useWebVoiceAgent({ guideId, guideName, voice, systemPrompt }: UseVoiceAgentOptions) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [transcripts, setTranscripts] = useState<VoiceTranscript[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextPlayTimeRef = useRef(0);
  const queuedSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const currentResponseIdRef = useRef<string | null>(null);
  const currentTranscriptRef = useRef("");
  const intentionalDisconnectRef = useRef(false);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const playPcmChunk = useCallback((base64: string) => {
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

  const interruptPlayback = useCallback(() => {
    for (const src of queuedSourcesRef.current) {
      try { src.stop(); } catch {}
    }
    queuedSourcesRef.current.length = 0;
    nextPlayTimeRef.current = 0;
  }, []);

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

  const connect = useCallback(async () => {
    setStatus("connecting");
    setError(null);
    intentionalDisconnectRef.current = false;

    try {
      const audioCtx = new AudioContext({ sampleRate: 24000 });
      if (audioCtx.state === "suspended") await audioCtx.resume();
      audioCtxRef.current = audioCtx;

      const baseUrl = getApiUrl();
      const tokenUrl = new URL("/api/voice/token", baseUrl);
      const tokenRes = await fetch(tokenUrl.toString(), {
        method: "POST",
        credentials: "include",
      });
      if (!tokenRes.ok) throw new Error("Failed to get voice token");
      const { token } = await tokenRes.json();

      const ws = new WebSocket("wss://api.x.ai/v1/realtime", [
        `xai-client-secret.${token}`,
      ]);
      wsRef.current = ws;

      const connectTimeout = setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) {
          ws.close();
          setStatus("error");
          setError("Connection timed out");
        }
      }, 10000);

      ws.onopen = async () => {
        clearTimeout(connectTimeout);

        ws.send(JSON.stringify({
          type: "session.update",
          session: {
            voice,
            instructions: systemPrompt,
            turn_detection: { type: "server_vad" },
            tools: [{ type: "web_search" }],
            input_audio_transcription: { model: "grok-2-audio" },
            audio: {
              input: { format: { type: "audio/pcm", rate: 24000 } },
              output: { format: { type: "audio/pcm", rate: 24000 } },
            },
          },
        }));

        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              sampleRate: 24000,
            },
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
              const b64 = audioToBase64(event.data);
              ws.send(JSON.stringify({
                type: "input_audio_buffer.append",
                audio: b64,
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
            setError("Microphone access denied - check browser permissions");
          } else if (micErr.name === "NotFoundError") {
            setError("No microphone found");
          } else {
            setError("Microphone error: " + micErr.message);
          }
          setStatus("error");
          ws.close();
        }
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);

        switch (msg.type) {
          case "input_audio_buffer.speech_started":
            interruptPlayback();
            ws.send(JSON.stringify({ type: "response.cancel" }));
            if (currentResponseIdRef.current) {
              setTranscripts((prev) =>
                prev.map((t) =>
                  t.id === currentResponseIdRef.current
                    ? { ...t, interrupted: true }
                    : t
                )
              );
              currentResponseIdRef.current = null;
              currentTranscriptRef.current = "";
            }
            break;

          case "conversation.item.input_audio_transcription.completed":
            if (msg.transcript?.trim()) {
              const id = Date.now().toString(36) + "-u";
              setTranscripts((prev) => [
                ...prev,
                { id, role: "user", text: msg.transcript.trim() },
              ]);
            }
            break;

          case "response.created":
            currentResponseIdRef.current = msg.response?.id || Date.now().toString(36) + "-a";
            currentTranscriptRef.current = "";
            setTranscripts((prev) => [
              ...prev,
              { id: currentResponseIdRef.current!, role: "assistant", text: "" },
            ]);
            break;

          case "response.output_audio.delta":
            if (msg.delta) {
              playPcmChunk(msg.delta);
            }
            break;

          case "response.output_audio_transcript.delta":
            if (msg.delta && currentResponseIdRef.current) {
              currentTranscriptRef.current += msg.delta;
              const rid = currentResponseIdRef.current;
              const fullText = currentTranscriptRef.current;
              setTranscripts((prev) =>
                prev.map((t) =>
                  t.id === rid ? { ...t, text: fullText } : t
                )
              );
            }
            break;

          case "response.done":
            currentResponseIdRef.current = null;
            currentTranscriptRef.current = "";
            break;

          case "error":
            console.error("Voice API error:", msg.code, msg.message);
            setError(msg.message || "Voice session error");
            break;
        }
      };

      ws.onerror = () => {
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
    } catch (err: any) {
      console.error("Voice connect error:", err);
      setError(err.message || "Failed to connect");
      setStatus("error");
    }
  }, [voice, systemPrompt, playPcmChunk, interruptPlayback, startMicLevelMonitor]);

  const disconnect = useCallback(() => {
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

    interruptPlayback();

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    analyserRef.current = null;
    setMicLevel(0);
    setStatus("idle");
  }, [interruptPlayback]);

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
  };
}

function useNativeVoiceAgent({ guideId, guideName, voice, systemPrompt }: UseVoiceAgentOptions) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [transcripts, setTranscripts] = useState<VoiceTranscript[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);

  const recordingRef = useRef<any>(null);
  const soundRef = useRef<any>(null);
  const conversationRef = useRef<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const intentionalStopRef = useRef(false);
  const micIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cleanupSound = useCallback(async () => {
    if (soundRef.current) {
      try {
        await soundRef.current.unloadAsync();
      } catch {}
      soundRef.current = null;
    }
  }, []);

  const connect = useCallback(async () => {
    if (status !== "idle" && status !== "error") return;

    try {
      const Audio = (await import("expo-av")).Audio;

      const { status: permStatus } = await Audio.requestPermissionsAsync();
      if (permStatus !== "granted") {
        setError("Microphone permission required. Please enable it in Settings.");
        setStatus("error");
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      intentionalStopRef.current = false;

      const recordingOptions = {
        ...Audio.RecordingOptionsPresets.HIGH_QUALITY,
        isMeteringEnabled: true,
      };
      const { recording } = await Audio.Recording.createAsync(recordingOptions);
      recordingRef.current = recording;
      setStatus("active");
      setError(null);

      micIntervalRef.current = setInterval(async () => {
        try {
          const recStatus = await recording.getStatusAsync();
          if (recStatus.isRecording && recStatus.metering != null) {
            const db = recStatus.metering;
            const normalized = Math.max(0, Math.min(1, (db + 60) / 60));
            setMicLevel(normalized);
          }
        } catch {}
      }, 100);
    } catch (err: any) {
      console.error("Native voice connect error:", err);
      setError(err.message || "Failed to start recording");
      setStatus("error");
    }
  }, [status, guideId]);

  const disconnect = useCallback(async () => {
    intentionalStopRef.current = true;

    if (micIntervalRef.current) {
      clearInterval(micIntervalRef.current);
      micIntervalRef.current = null;
    }
    setMicLevel(0);

    const recording = recordingRef.current;
    if (!recording) {
      setStatus("idle");
      return;
    }
    recordingRef.current = null;

    setStatus("processing");

    try {
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();

      if (!uri) {
        setError("No recording captured");
        setStatus("idle");
        return;
      }

      const Audio = (await import("expo-av")).Audio;
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
      });

      const baseUrl = getApiUrl();
      const formData = new FormData();

      const fileExt = uri.split(".").pop() || "m4a";
      formData.append("audio", {
        uri,
        name: `recording.${fileExt}`,
        type: `audio/${fileExt === "m4a" ? "mp4" : fileExt}`,
      } as any);
      formData.append("guideId", guideId);
      formData.append("conversation", JSON.stringify(conversationRef.current));

      const apiUrl = new URL("/api/voice/chat", baseUrl);
      const response = await fetch(apiUrl.toString(), {
        method: "POST",
        body: formData,
        credentials: "include",
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({ error: "Request failed" }));
        throw new Error(errData.error || `Server error: ${response.status}`);
      }

      const data = await response.json();

      if (data.transcript) {
        const userId = Date.now().toString(36) + "-u";
        setTranscripts((prev) => [
          ...prev,
          { id: userId, role: "user", text: data.transcript },
        ]);
        conversationRef.current.push({ role: "user", content: data.transcript });
      }

      if (data.reply) {
        const assistantId = Date.now().toString(36) + "-a";
        setTranscripts((prev) => [
          ...prev,
          { id: assistantId, role: "assistant", text: data.reply },
        ]);
        conversationRef.current.push({ role: "assistant", content: data.reply });

        if (data.audioUrl) {
          try {
            await cleanupSound();
            const audioFullUrl = new URL(data.audioUrl, baseUrl).toString();
            const { sound } = await Audio.Sound.createAsync(
              { uri: audioFullUrl },
              { shouldPlay: true }
            );
            soundRef.current = sound;
            sound.setOnPlaybackStatusUpdate((playbackStatus: any) => {
              if (playbackStatus.didJustFinish) {
                cleanupSound();
              }
            });
          } catch (audioErr: any) {
            console.error("Audio playback failed, using speech:", audioErr.message);
            try {
              const Speech = await import("expo-speech");
              Speech.speak(data.reply, { rate: 1.0, pitch: 1.0 });
            } catch {}
          }
        } else {
          try {
            const Speech = await import("expo-speech");
            Speech.speak(data.reply, { rate: 1.0, pitch: 1.0 });
          } catch {}
        }
      }

      setStatus("idle");
    } catch (err: any) {
      console.error("Voice chat error:", err);
      setError(err.message || "Voice chat failed");
      setStatus("error");
      setTimeout(() => {
        setError(null);
        setStatus("idle");
      }, 4000);
    }
  }, [guideId, cleanupSound]);

  useEffect(() => {
    return () => {
      intentionalStopRef.current = true;
      if (micIntervalRef.current) {
        clearInterval(micIntervalRef.current);
      }
      if (recordingRef.current) {
        recordingRef.current.stopAndUnloadAsync().catch(() => {});
      }
      cleanupSound();
    };
  }, [cleanupSound]);

  return {
    status,
    transcripts,
    error,
    micLevel,
    connect,
    disconnect,
  };
}

export function useVoiceAgent(options: UseVoiceAgentOptions) {
  if (Platform.OS === "web") {
    return useWebVoiceAgent(options);
  }
  return useNativeVoiceAgent(options);
}
