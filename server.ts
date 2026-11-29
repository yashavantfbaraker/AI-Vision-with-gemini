import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Modality, ThinkingLevel, Type } from "@google/genai";
import type { LiveServerMessage } from "@google/genai";
import { WebSocketServer, WebSocket } from "ws";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BASE64_LENGTH = 6 * 1024 * 1024; // ~4.5MB binary image

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

interface AnalyzeRequestBody {
  imageBase64?: unknown;
  mimeType?: unknown;
  mode?: unknown;
  question?: unknown;
  language?: unknown;
  detailLevel?: unknown;
}

function sanitizeTextInput(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "8mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"),
      liveCameraSupported: true,
    });
  });

  app.post("/api/vision/analyze", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as AnalyzeRequestBody;
      const rawImage = typeof body.imageBase64 === "string" ? body.imageBase64 : "";
      const mimeType = typeof body.mimeType === "string" ? body.mimeType : "image/jpeg";
      const mode = body.mode === "read" || body.mode === "ask" ? body.mode : "describe";
      const question = sanitizeTextInput(body.question, 500);
      const language = sanitizeTextInput(body.language, 60) || "English";
      const detailLevel = body.detailLevel === "detailed" ? "detailed" : "concise";

      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        res.status(400).json({ error: "Unsupported image format. Please use JPEG, PNG, or WebP." });
        return;
      }

      const base64Data = rawImage.includes(",") ? rawImage.split(",")[1] ?? "" : rawImage;
      if (!base64Data || base64Data.length > MAX_BASE64_LENGTH) {
        res.status(400).json({ error: "Camera frame is missing or exceeds maximum size." });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: "AI service key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.",
        });
        return;
      }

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

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
            {
              text: userPrompt,
            },
          ],
        },
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              spokenText: {
                type: Type.STRING,
                description: "Natural spoken description or answer in the requested language, free of markdown.",
              },
              hasHazard: {
                type: Type.BOOLEAN,
                description: "True if stairs, vehicles, wet floor, fire, holes, drop-offs, or collision hazards are detected.",
              },
              hazardWarning: {
                type: Type.STRING,
                description: "Short urgent hazard alert if hasHazard is true, otherwise empty string.",
              },
              detectedItems: {
                type: Type.ARRAY,
                description: "Key detected items or text snippets with spatial position.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    position: { type: Type.STRING, description: "left, center, right, ahead, floor, etc." },
                    distance: { type: Type.STRING, description: "e.g., 2 steps away, arm's reach, far" },
                  },
                  required: ["label", "position", "distance"],
                },
              },
            },
            required: ["spokenText", "hasHazard", "hazardWarning", "detectedItems"],
          },
        },
      });

      const rawText = (response.text ?? "{}").trim();
      const parsed = JSON.parse(rawText) as {
        spokenText?: string;
        hasHazard?: boolean;
        hazardWarning?: string;
        detectedItems?: Array<{ label: string; position: string; distance: string }>;
      };

      res.json({
        spokenText: parsed.spokenText || "I could not see clearly. Please hold the camera steady and try again.",
        hasHazard: Boolean(parsed.hasHazard),
        hazardWarning: parsed.hazardWarning || "",
        detectedItems: Array.isArray(parsed.detectedItems) ? parsed.detectedItems : [],
        timestamp: Date.now(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to analyze camera frame.";
      console.error("Vision analyze error:", message);
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: "/api/live" });

  wss.on("connection", async (clientWs: WebSocket, req: http.IncomingMessage) => {
    const ai = getGeminiClient();
    if (!ai) {
      clientWs.send(
        JSON.stringify({
          error: "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
        })
      );
      clientWs.close();
      return;
    }

    const reqUrl = new URL(req.url || "/api/live", `http://${req.headers.host || "localhost"}`);
    const language = sanitizeTextInput(reqUrl.searchParams.get("lang"), 60) || "English";

    let session: Awaited<ReturnType<typeof ai.live.connect>> | null = null;
    let isClosed = false;

    try {
      session = await ai.live.connect({
        model: "gemini-3.8-live",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction:
            buildVisionSystemInstruction(language) +
            " You are connected to a live real-time camera stream and microphone. Answer user questions naturally as they point the camera, proactively warn about stairs, vehicles, or obstacles when you see them, and remember you do not replace a white cane, guide dog, or human help.",
        },
        callbacks: {
          onopen: () => {
            if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ ready: true }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (isClosed || clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
          },
          onerror: (err: unknown) => {
            if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
              const msg = err instanceof Error ? err.message : "Live camera session error.";
              clientWs.send(JSON.stringify({ error: msg }));
            }
          },
          onclose: () => {
            if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not connect to Gemini Live Camera.";
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ error: msg }));
        clientWs.close();
      }
      return;
    }

    clientWs.on("message", (raw: Buffer) => {
      if (isClosed || !session) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          data?: string;
          text?: string;
        };
        if (msg.type === "audio" && typeof msg.data === "string" && msg.data.length > 0) {
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (msg.type === "video" && typeof msg.data === "string" && msg.data.length > 0) {
          session.sendRealtimeInput({
            video: { data: msg.data, mimeType: "image/jpeg" },
          });
        } else if (msg.type === "text" && typeof msg.text === "string" && msg.text.trim()) {
          session.sendRealtimeInput({
            text: msg.text.trim().slice(0, 500),
          });
        }
      } catch {
        // Ignore malformed websocket frames
      }
    });

    clientWs.on("close", () => {
      isClosed = true;
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
    });
  });

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`AI Vision server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
