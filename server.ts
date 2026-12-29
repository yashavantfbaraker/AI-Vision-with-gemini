import "dotenv/config";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, Modality, type LiveServerMessage, type Session } from "@google/genai";
import express, { type Request, type Response } from "express";
import { WebSocket, WebSocketServer } from "ws";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

const ALLOWED_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_MODES = new Set(["describe", "read", "ask"]);
const ALLOWED_DETAIL_LEVELS = new Set(["concise", "detailed"]);
const ALLOWED_LANGUAGES = new Set([
  "English",
  "Hindi",
  "Kannada",
  "Tamil",
  "Telugu",
  "Marathi",
  "Bengali",
  "Spanish",
  "French",
]);

const MAX_IMAGE_BASE64_LENGTH = 5_000_000; // ~3.75 MB decoded image
const MAX_QUESTION_LENGTH = 500;
const MAX_WS_PAYLOAD_BYTES = 2 * 1024 * 1024;
const MAX_LIVE_VIDEO_BASE64_LENGTH = 1_500_000;
const MAX_LIVE_AUDIO_BASE64_LENGTH = 200_000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Live API (BidiGenerateContent) requires v1beta (@google/genai >= 3.0.0 defaults to v1).
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

function buildVisionSystemInstruction(language: string): string {
  return [
    "You are AI Vision, a calm, trustworthy assistive guide for a blind or low-vision person.",
    `Respond exclusively in ${language}.`,
    "Speak directly to the user in clear, natural, everyday spoken sentences.",
    "Always describe positions relative to the camera: 'directly ahead', 'on your left', 'slightly right', and estimate approximate step distances (e.g., 'about 2 steps away', 'within arm's reach') when visible.",
    "Prioritize immediate safety hazards first: stairs (up or down), drop-offs, moving or parked vehicles, bicycles, wet floors, open holes, fire, smoke, sharp obstacles, or oncoming people.",
    "If text is blurry or cut off, say so honestly instead of guessing.",
    "Never pretend to be certain when the image is dark, blurry, or obscured.",
    "Do not output markdown, bullet symbols, or emojis because your reply is spoken aloud.",
  ].join(" ");
}

function sanitizeLanguage(raw: unknown): string {
  if (typeof raw !== "string") return "English";
  const trimmed = raw.trim();
  return ALLOWED_LANGUAGES.has(trimmed) ? trimmed : "English";
}

function formatUpstreamError(err: unknown, fallback: string): { status: number; message: string } {
  let rawMessage = fallback;
  let status = 500;

  if (err instanceof Error && err.message) {
    rawMessage = err.message;
  } else if (typeof err === "object" && err !== null) {
    const rec = err as { status?: unknown; code?: unknown; message?: unknown; error?: { message?: unknown; status?: unknown } };
    if (typeof rec.error?.message === "string" && rec.error.message) {
      rawMessage = rec.error.message;
    } else if (typeof rec.message === "string" && rec.message) {
      rawMessage = rec.message;
    }
    if (typeof rec.status === "number" && rec.status >= 400 && rec.status < 600) {
      status = rec.status;
    }
  }

  const upper = rawMessage.toUpperCase();
  if (upper.includes("API_KEY_INVALID") || upper.includes("PERMISSION_DENIED")) {
    return {
      status: 403,
      message: "Gemini API key could not be authorized. Please check GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  if (upper.includes("RESOURCE_EXHAUSTED") || upper.includes("429")) {
    return {
      status: 429,
      message: "Gemini rate limit or quota reached. Please wait a moment and try again.",
    };
  }
  return { status, message: rawMessage };
}

function isSameOriginUpgrade(req: http.IncomingMessage): boolean {
  const originHeader = req.headers.origin;
  if (!originHeader) return true;
  try {
    const originHost = new URL(originHeader).host.toLowerCase();
    const forwardedHost =
      typeof req.headers["x-forwarded-host"] === "string"
        ? req.headers["x-forwarded-host"].split(",")[0]?.trim().toLowerCase()
        : "";
    const host = (req.headers.host ?? "").trim().toLowerCase();
    return originHost === host || (Boolean(forwardedHost) && originHost === forwardedHost);
  } catch {
    return false;
  }
}

function sendWsJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "6mb" }));

app.post("/api/vision/analyze", async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY?.trim()) {
    res.status(503).json({
      error: "Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.",
    });
    return;
  }

  const body = req.body as {
    imageBase64?: unknown;
    mimeType?: unknown;
    mode?: unknown;
    question?: unknown;
    language?: unknown;
    detailLevel?: unknown;
  };

  if (
    typeof body?.imageBase64 !== "string" ||
    body.imageBase64.length === 0 ||
    body.imageBase64.length > MAX_IMAGE_BASE64_LENGTH
  ) {
    res.status(400).json({ error: "A valid camera image is required." });
    return;
  }

  const mimeType = typeof body.mimeType === "string" ? body.mimeType.trim().toLowerCase() : "";
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    res.status(400).json({ error: "Unsupported image format. Use JPEG, PNG, or WebP." });
    return;
  }

  const mode = typeof body.mode === "string" && ALLOWED_MODES.has(body.mode) ? body.mode : "describe";
  const detailLevel =
    typeof body.detailLevel === "string" && ALLOWED_DETAIL_LEVELS.has(body.detailLevel)
      ? body.detailLevel
      : "concise";
  const language = sanitizeLanguage(body.language);
  const question =
    typeof body.question === "string" ? body.question.trim().slice(0, MAX_QUESTION_LENGTH) : "";

  const systemInstruction =
    buildVisionSystemInstruction(language) +
    " If any hazard is present, set hasHazard to true and write a short, urgent, clear warning in hazardWarning.";

  let userPrompt = "";
  if (mode === "read") {
    userPrompt =
      "Read all visible text in this image aloud clearly and in logical reading order (signs, boards, labels, medicine strips, currency notes, menus, bus numbers, or documents). If it is a medicine strip or bill, highlight key numbers, expiry dates, or amounts clearly. If there is no readable text, say 'No readable text is visible right now.'";
  } else if (mode === "ask") {
    userPrompt = question
      ? `The user asks: "${question}". Answer this question directly and concisely based on what is visible in the camera frame. Mention any immediate safety hazard if relevant.`
      : "Answer what the user is showing you clearly and concisely.";
  } else {
    userPrompt =
      detailLevel === "detailed"
        ? "Describe the surroundings in front of the user clearly in 2 to 4 short sentences: people, doors, stairs, vehicles, furniture, signs, and their left/center/right position and approximate steps away."
        : "Give a short, clear description (1 to 2 sentences) of what is directly in front of the user: key people, obstacles, doors, stairs, vehicles, and their position and approximate step distance.";
  }

  try {
    const interaction = await ai.interactions.create({
      model: "gemini-4-hydrogen",
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: "low",
      },
      store: false,
      input: [
        {
          type: "image",
          mime_type: mimeType,
          data: body.imageBase64,
        },
        {
          type: "text",
          text: userPrompt,
        },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            spokenText: {
              type: "string",
              description: "Natural spoken description or answer in the requested language, free of markdown.",
            },
            hasHazard: {
              type: "boolean",
              description:
                "True if stairs, vehicles, wet floor, fire, holes, drop-offs, or collision hazards are detected.",
            },
            hazardWarning: {
              type: "string",
              description: "Short urgent hazard alert if hasHazard is true, otherwise empty string.",
            },
            detectedItems: {
              type: "array",
              description: "Key detected items or text snippets with spatial position.",
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  position: { type: "string", description: "left, center, right, ahead, floor, etc." },
                  distance: { type: "string", description: "e.g., 2 steps away, arm's reach, far" },
                },
                required: ["label", "position", "distance"],
              },
            },
          },
          required: ["spokenText", "hasHazard", "hazardWarning", "detectedItems"],
        },
      },
    });

    const rawText = (interaction.output_text ?? "{}").trim();
    const parsed = JSON.parse(rawText) as {
      spokenText?: string;
      hasHazard?: boolean;
      hazardWarning?: string;
      detectedItems?: Array<{ label: string; position: string; distance: string }>;
    };

    res.json({
      spokenText:
        parsed.spokenText || "I could not see clearly. Please hold the camera steady and try again.",
      hasHazard: Boolean(parsed.hasHazard),
      hazardWarning: typeof parsed.hazardWarning === "string" ? parsed.hazardWarning : "",
      detectedItems: Array.isArray(parsed.detectedItems) ? parsed.detectedItems : [],
      timestamp: Date.now(),
      mode,
    });
  } catch (err: unknown) {
    const formatted = formatUpstreamError(err, "Could not analyze this camera view.");
    res.status(formatted.status).json({ error: formatted.message });
  }
});

const server = http.createServer(app);
const wss = new WebSocketServer({
  noServer: true,
  maxPayload: MAX_WS_PAYLOAD_BYTES,
});

server.on("upgrade", (req, socket, head) => {
  let pathname = "";
  try {
    pathname = new URL(req.url ?? "/", "http://localhost").pathname;
  } catch {
    socket.destroy();
    return;
  }

  if (pathname !== "/api/live") {
    return;
  }

  if (!isSameOriginUpgrade(req)) {
    socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit("connection", ws, req);
  });
});

wss.on("connection", async (clientWs: WebSocket, req: http.IncomingMessage) => {
  let closed = false;
  let session: Session | null = null;

  const cleanup = () => {
    closed = true;
    if (session) {
      try {
        session.close();
      } catch {
        // Ignore close errors
      }
      session = null;
    }
  };

  clientWs.on("close", cleanup);
  clientWs.on("error", cleanup);

  if (!process.env.GEMINI_API_KEY?.trim()) {
    sendWsJson(clientWs, {
      type: "error",
      message: "Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.",
    });
    clientWs.close();
    return;
  }

  let language = "English";
  try {
    const parsedUrl = new URL(req.url ?? "/", "http://localhost");
    language = sanitizeLanguage(parsedUrl.searchParams.get("language"));
  } catch {
    language = "English";
  }

  clientWs.on("message", (raw) => {
    if (closed || !session) return;
    try {
      const msg = JSON.parse(raw.toString()) as {
        type?: unknown;
        data?: unknown;
        mimeType?: unknown;
        text?: unknown;
      };

      if (msg.type === "audio") {
        if (typeof msg.data === "string" && msg.data.length > 0 && msg.data.length <= MAX_LIVE_AUDIO_BASE64_LENGTH) {
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: "audio/pcm;rate=16000" },
          });
        }
      } else if (msg.type === "video") {
        const mimeType = typeof msg.mimeType === "string" ? msg.mimeType.trim().toLowerCase() : "image/jpeg";
        if (
          ALLOWED_IMAGE_MIME_TYPES.has(mimeType) &&
          typeof msg.data === "string" &&
          msg.data.length > 0 &&
          msg.data.length <= MAX_LIVE_VIDEO_BASE64_LENGTH
        ) {
          session.sendRealtimeInput({
            video: { data: msg.data, mimeType },
          });
        }
      } else if (msg.type === "text") {
        const text = typeof msg.text === "string" ? msg.text.trim().slice(0, MAX_QUESTION_LENGTH) : "";
        if (text) {
          session.sendClientContent({
            turns: [{ role: "user", parts: [{ text }] }],
            turnComplete: true,
          });
        }
      }
    } catch {
      // Ignore malformed client frames
    }
  });

  try {
    const liveSession = await liveAi.live.connect({
      model: "gemini-4-live",
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction: buildVisionSystemInstruction(language),
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          if (closed) return;
          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            sendWsJson(clientWs, {
              type: "inputTranscript",
              text: content.inputTranscription.text,
            });
          }
          if (content?.outputTranscription?.text) {
            sendWsJson(clientWs, {
              type: "outputTranscript",
              text: content.outputTranscription.text,
            });
          }
          if (content?.interrupted) {
            sendWsJson(clientWs, { type: "interrupted" });
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              sendWsJson(clientWs, {
                type: "audio",
                data: part.inlineData.data,
              });
            }
          }
        },
        onerror: (err: unknown) => {
          if (closed) return;
          const formatted = formatUpstreamError(err, "Lost connection to Gemini Live Camera.");
          sendWsJson(clientWs, { type: "error", message: formatted.message });
        },
        onclose: () => {
          if (closed) return;
          cleanup();
          sendWsJson(clientWs, { type: "close" });
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.close();
          }
        },
      },
    });

    if (closed) {
      try {
        liveSession.close();
      } catch {
        // Ignore close errors
      }
      return;
    }

    session = liveSession;
    sendWsJson(clientWs, { type: "ready" });

    try {
      liveSession.sendClientContent({
        turns: [
          {
            role: "user",
            parts: [
              {
                text: "Briefly greet me in one short sentence and tell me what is directly in front of the camera right now.",
              },
            ],
          },
        ],
        turnComplete: true,
      });
    } catch {
      // Ignore initial prompt errors if session closes immediately
    }
  } catch (err: unknown) {
    if (!closed) {
      const formatted = formatUpstreamError(
        err,
        "Could not connect to Gemini Live Camera. Please check your internet connection."
      );
      sendWsJson(clientWs, { type: "error", message: formatted.message });
      cleanup();
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close();
      }
    }
  }
});

async function startServer(): Promise<void> {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: { server },
        watch: process.env.DISABLE_HMR === "true" ? null : undefined,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`AI Vision server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
