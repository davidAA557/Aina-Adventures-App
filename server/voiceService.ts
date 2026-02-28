import WebSocket from "ws";
import { exec } from "child_process";
import * as fs from "fs";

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

function convertToPcm(inputPath: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const outPath = inputPath + ".pcm";
    exec(
      `ffmpeg -y -i "${inputPath}" -f s16le -acodec pcm_s16le -ar 24000 -ac 1 "${outPath}"`,
      { timeout: 15000 },
      (err) => {
        if (err) {
          reject(new Error("Failed to convert audio: " + err.message));
          return;
        }
        try {
          const pcmData = fs.readFileSync(outPath);
          fs.unlinkSync(outPath);
          resolve(pcmData);
        } catch (readErr: any) {
          reject(new Error("Failed to read converted audio: " + readErr.message));
        }
      }
    );
  });
}

export async function transcribeAudio(audioFilePath: string): Promise<string> {
  if (!XAI_API_KEY) {
    throw new Error("XAI_API_KEY is not configured");
  }

  const pcmData = await convertToPcm(audioFilePath);

  if (pcmData.length < 100) {
    return "";
  }

  const { token } = await mintVoiceToken();

  return new Promise((resolve, reject) => {
    let ws: WebSocket;
    let settled = false;
    let transcript = "";
    let sessionReady = false;

    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try { ws?.close(); } catch {}
      fn();
    };

    const timeout = setTimeout(() => {
      settle(() => reject(new Error("Transcription timed out")));
    }, 20000);

    try {
      ws = new WebSocket("wss://api.x.ai/v1/realtime", [
        `xai-client-secret.${token}`,
      ]);
    } catch (err: any) {
      clearTimeout(timeout);
      return reject(new Error("WebSocket creation failed: " + err.message));
    }

    ws.on("open", () => {
      ws.send(JSON.stringify({
        type: "session.update",
        session: {
          instructions: "Listen to the audio and respond with a very brief acknowledgment.",
          turn_detection: null,
          input_audio_transcription: { model: "grok-2-audio" },
          audio: {
            input: { format: { type: "audio/pcm", rate: 24000 } },
            output: { format: { type: "audio/pcm", rate: 24000 } },
          },
        },
      }));
    });

    ws.on("message", (data: Buffer) => {
      if (settled) return;
      try {
        const msg = JSON.parse(data.toString());

        if (msg.type === "session.created" || msg.type === "session.updated") {
          if (!sessionReady) {
            sessionReady = true;

            const CHUNK_SIZE = 8192;
            for (let i = 0; i < pcmData.length; i += CHUNK_SIZE) {
              const chunk = pcmData.subarray(i, Math.min(i + CHUNK_SIZE, pcmData.length));
              ws.send(JSON.stringify({
                type: "input_audio_buffer.append",
                audio: chunk.toString("base64"),
              }));
            }

            ws.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
            ws.send(JSON.stringify({ type: "response.create" }));
          }
        }

        if (msg.type === "conversation.item.input_audio_transcription.completed") {
          if (msg.transcript?.trim()) {
            transcript = msg.transcript.trim();
          }
        }

        if (msg.type === "response.done") {
          settle(() => resolve(transcript));
        }

        if (msg.type === "error") {
          console.error("Realtime API error:", msg.error || msg);
          settle(() => reject(new Error(msg.error?.message || "Realtime API error")));
        }
      } catch {}
    });

    ws.on("error", (err) => {
      settle(() => reject(new Error("WebSocket error: " + err.message)));
    });

    ws.on("close", () => {
      settle(() => resolve(transcript));
    });
  });
}
