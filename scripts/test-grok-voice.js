#!/usr/bin/env node
/**
 * Grok Realtime Voice API — Test Script
 * Connects to xAI's realtime WebSocket, sends text messages every 5s,
 * logs all responses (text + audio metadata), and auto-reconnects.
 *
 * Usage: node scripts/test-grok-voice.js
 * Requires: XAI_API_KEY environment variable
 */

const WebSocket = require("ws");

const ENDPOINT = "wss://api.x.ai/v1/realtime";
const API_KEY = process.env.XAI_API_KEY;
const RECONNECT_DELAY_MS = 3000;
const FAKE_MIC_INTERVAL_MS = 5000;
const TEST_MESSAGE = "Hello, I'm testing Grok in my travel app!";

if (!API_KEY) {
  console.error("Error: XAI_API_KEY environment variable is not set.");
  process.exit(1);
}

let ws = null;
let reconnectTimer = null;
let fakeMicTimer = null;
let sessionReady = false;
let reconnectCount = 0;

function log(label, data) {
  const ts = new Date().toISOString().slice(11, 23);
  console.log(`[${ts}] ${label}`, typeof data === "object" ? JSON.stringify(data, null, 2) : data);
}

// Generate a short burst of PCM silence (16kHz mono) as base64
function silencePcmChunk(durationMs = 100) {
  const sampleRate = 16000;
  const samples = Math.floor((sampleRate * durationMs) / 1000);
  const buf = Buffer.alloc(samples * 2, 0); // 16-bit = 2 bytes per sample
  return buf.toString("base64");
}

function sendJson(payload) {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
    log("SEND", { type: payload.type });
  }
}

function configureSession() {
  sendJson({
    type: "session.update",
    session: {
      voice: "Ara",
      instructions: "You are a friendly Hawaiian tour guide. Keep replies short.",
      turn_detection: { type: "server_vad" },
      input_audio_transcription: { model: "grok-2-audio" },
      audio: {
        input: { format: { type: "audio/pcm", rate: 16000 } },
        output: { format: { type: "audio/pcm", rate: 24000 } },
      },
    },
  });
}

function sendFakeMessage() {
  if (!sessionReady) return;

  log("SIM", `Sending fake mic text: "${TEST_MESSAGE}"`);

  // Inject text as a conversation item (clean approach without audio encoding)
  sendJson({
    type: "conversation.item.create",
    item: {
      type: "message",
      role: "user",
      content: [{ type: "input_text", text: TEST_MESSAGE }],
    },
  });

  // Also send a short PCM silence chunk to simulate mic activity
  sendJson({
    type: "input_audio_buffer.append",
    audio: silencePcmChunk(200),
  });

  // Trigger a response
  sendJson({ type: "response.create" });
}

function connect() {
  log("CONN", `Connecting to ${ENDPOINT} (attempt ${++reconnectCount})`);

  ws = new WebSocket(ENDPOINT, {
    headers: { Authorization: `Bearer ${API_KEY}` },
  });

  ws.on("open", () => {
    log("CONN", "WebSocket connected");
    reconnectCount = 0;
    configureSession();

    // Start fake mic simulator
    fakeMicTimer = setInterval(sendFakeMessage, FAKE_MIC_INTERVAL_MS);
  });

  ws.on("message", (data, isBinary) => {
    if (isBinary) {
      log("RECV [AUDIO]", `Binary audio chunk — ${data.length} bytes`);
      return;
    }

    try {
      const msg = JSON.parse(data.toString());
      switch (msg.type) {
        case "session.created":
        case "session.updated":
          sessionReady = true;
          log("RECV", { type: msg.type, session_id: msg.session?.id });
          break;

        case "input_audio_buffer.speech_started":
          log("RECV", "Speech detected — VAD triggered");
          break;

        case "conversation.item.input_audio_transcription.completed":
          log("RECV [TRANSCRIPT USER]", msg.transcript);
          break;

        case "response.output_audio_transcript.delta":
          process.stdout.write(msg.delta || "");
          break;

        case "response.output_audio_transcript.done":
          console.log(); // newline after streaming transcript
          log("RECV [TRANSCRIPT GUIDE]", msg.transcript);
          break;

        case "response.output_audio.delta":
          log("RECV [AUDIO CHUNK]", `base64 audio — ${(msg.delta?.length || 0)} chars`);
          break;

        case "response.done":
          log("RECV", { type: "response.done", usage: msg.response?.usage });
          break;

        case "error":
          log("ERROR", { code: msg.code, message: msg.message });
          break;

        default:
          log("RECV", { type: msg.type });
      }
    } catch (e) {
      log("PARSE ERROR", e.message);
    }
  });

  ws.on("close", (code, reason) => {
    sessionReady = false;
    clearInterval(fakeMicTimer);
    log("CONN", `Disconnected — code ${code}, reason: ${reason?.toString() || "none"}`);

    if (code !== 1000) {
      log("CONN", `Reconnecting in ${RECONNECT_DELAY_MS}ms...`);
      reconnectTimer = setTimeout(connect, RECONNECT_DELAY_MS);
    }
  });

  ws.on("error", (err) => {
    log("ERROR", err.message);
  });
}

process.on("SIGINT", () => {
  log("CONN", "Shutting down...");
  clearInterval(fakeMicTimer);
  clearTimeout(reconnectTimer);
  ws?.close(1000, "User exit");
  process.exit(0);
});

connect();
