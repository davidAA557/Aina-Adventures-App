import * as fs from "fs";
import * as path from "path";

const XAI_API_KEY = process.env.XAI_API_KEY;

export async function mintVoiceToken(): Promise<{ token: string; expiresAt: number }> {
  if (!XAI_API_KEY) {
    throw new Error("XAI_API_KEY is not configured");
  }

  const res = await fetch("https://api.x.ai/v1/realtime/client_secrets", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${XAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      expires_after: { seconds: 300 },
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    console.error("Voice token error:", res.status, text);
    throw new Error(`Failed to mint voice token: ${res.status}`);
  }

  const data = await res.json();
  return {
    token: data.value,
    expiresAt: data.expires_at,
  };
}

export async function transcribeAudio(filePath: string): Promise<string> {
  if (!XAI_API_KEY) {
    throw new Error("XAI_API_KEY is not configured");
  }

  const audioBuffer = fs.readFileSync(filePath);
  const base64Audio = audioBuffer.toString("base64");

  const ext = path.extname(filePath).toLowerCase().replace(".", "");
  const mimeMap: Record<string, string> = {
    m4a: "audio/mp4",
    mp4: "audio/mp4",
    wav: "audio/wav",
    mp3: "audio/mpeg",
    webm: "audio/webm",
    ogg: "audio/ogg",
    caf: "audio/x-caf",
    "3gp": "audio/3gpp",
    aac: "audio/aac",
  };
  const mimeType = mimeMap[ext] || "audio/mp4";

  const res = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${XAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "grok-2-audio",
      messages: [
        {
          role: "system",
          content:
            "Transcribe the audio exactly as spoken. Return ONLY the transcription text, nothing else. Auto-detect the language.",
        },
        {
          role: "user",
          content: [
            {
              type: "audio_url",
              audio_url: {
                url: `data:${mimeType};base64,${base64Audio}`,
              },
            },
          ],
        },
      ],
      temperature: 0,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    console.error("Transcription error:", res.status, text);
    throw new Error(`Transcription failed: ${res.status}`);
  }

  const data = await res.json();
  const transcript = data.choices?.[0]?.message?.content?.trim() || "";
  return transcript;
}

export async function generateTTS(
  text: string,
  voice: string
): Promise<Buffer> {
  if (!XAI_API_KEY) {
    throw new Error("XAI_API_KEY is not configured");
  }

  const res = await fetch("https://api.x.ai/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${XAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "grok-2-tts",
      input: text,
      voice: voice,
      response_format: "wav",
      speed: 1.0,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error("TTS error:", res.status, errText);
    throw new Error(`TTS failed: ${res.status}`);
  }

  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
