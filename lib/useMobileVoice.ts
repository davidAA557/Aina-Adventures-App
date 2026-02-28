import { useState, useRef, useCallback, useEffect } from "react";
import { Platform } from "react-native";
import { Audio } from "expo-av";
import * as Speech from "expo-speech";
import { getApiUrl } from "@/lib/query-client";

export type MobileVoiceStatus = "idle" | "recording" | "processing" | "speaking" | "error";

interface VoiceTranscript {
  id: string;
  role: "user" | "assistant";
  text: string;
}

interface UseMobileVoiceOptions {
  guideId: string;
  guideName: string;
}

export function useMobileVoice({ guideId, guideName }: UseMobileVoiceOptions) {
  const [status, setStatus] = useState<MobileVoiceStatus>("idle");
  const [transcripts, setTranscripts] = useState<VoiceTranscript[]>([]);
  const [error, setError] = useState<string | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const conversationRef = useRef<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const isMountedRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      Speech.stop();
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      if (recordingRef.current) {
        recordingRef.current.stopAndUnloadAsync().catch(() => {});
        recordingRef.current = null;
      }
    };
  }, []);

  const startRecording = useCallback(async () => {
    try {
      setError(null);

      const { status: permStatus } = await Audio.requestPermissionsAsync();
      if (permStatus !== "granted") {
        setError("Microphone permission is required for voice chat");
        setStatus("error");
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      recordingRef.current = recording;
      setStatus("recording");
    } catch (err: any) {
      console.error("Start recording error:", err);
      setError("Could not start recording: " + (err.message || "Unknown error"));
      setStatus("error");
    }
  }, []);

  const stopRecording = useCallback(async () => {
    const recording = recordingRef.current;
    if (!recording) return;

    setStatus("processing");
    recordingRef.current = null;

    try {
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      if (!uri) {
        throw new Error("No recording file found");
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
      });

      const controller = new AbortController();
      abortRef.current = controller;
      const timeout = setTimeout(() => controller.abort(), 30000);

      const formData = new FormData();
      formData.append("audio", {
        uri,
        name: "recording.m4a",
        type: "audio/m4a",
      } as any);
      formData.append("guideId", guideId);
      formData.append("conversation", JSON.stringify(conversationRef.current.slice(-10)));

      const apiUrl = getApiUrl();
      const url = new URL("/api/voice/message", apiUrl).toString();
      const response = await fetch(url, {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to process voice message");
      }

      const data = await response.json();

      if (!isMountedRef.current) return;

      if (data.userText) {
        const userId = Date.now().toString(36) + "-u";
        setTranscripts((prev) => [...prev, { id: userId, role: "user", text: data.userText }]);
        conversationRef.current.push({ role: "user", content: data.userText });
      }

      if (data.reply) {
        const replyId = Date.now().toString(36) + "-a";
        setTranscripts((prev) => [...prev, { id: replyId, role: "assistant", text: data.reply }]);
        conversationRef.current.push({ role: "assistant", content: data.reply });

        setStatus("speaking");
        Speech.speak(data.reply, {
          language: "en-US",
          rate: 0.95,
          onDone: () => {
            if (isMountedRef.current) setStatus("idle");
          },
          onError: () => {
            if (isMountedRef.current) setStatus("idle");
          },
          onStopped: () => {
            if (isMountedRef.current) setStatus("idle");
          },
        });
      } else {
        setStatus("idle");
      }
    } catch (err: any) {
      console.error("Voice message error:", err);
      if (isMountedRef.current) {
        setError(err.message || "Failed to process voice message");
        setStatus("error");
        setTimeout(() => {
          if (isMountedRef.current) {
            setError(null);
            setStatus("idle");
          }
        }, 4000);
      }
    }
  }, [guideId]);

  const cancelRecording = useCallback(async () => {
    Speech.stop();
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (recordingRef.current) {
      await recordingRef.current.stopAndUnloadAsync().catch(() => {});
      recordingRef.current = null;
    }
    setStatus("idle");
    setError(null);
  }, []);

  return {
    status,
    transcripts,
    error,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
