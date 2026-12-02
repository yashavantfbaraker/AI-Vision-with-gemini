import "dotenv/config";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { type Request, type Response } from "express";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type LiveServerMessage,
  type Session,
} from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

function getAiClient(apiVersion?: "v1beta"): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured. Add it in Settings > Secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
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

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (typeof err === "object" && err !== null) {
    const record = err as { message?: unknown; error?: { message?: unknown } };
    if (typeof record.error?.message === "string" && record.error.message) {
      return record.error.message;
    }
    if (typeof record.message === "string" && record.message) {
      return record.message;
    }
  }
  return fallback;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: "10mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hasKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post("/api/vision/analyze", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        imageBase64?: string;
        mimeType?: string;
        mode?: "describe" | "read" | "ask";
        question?: string;
        language?: string;
        detailLevel?: "concise" | "detailed";
      };

      const imageBase64 = body.imageBase64?.trim();
      const mimeType = body.mimeType?.trim() || "image/jpeg";
      const mode = body.mode || "describe";
      const language = body.language?.trim() || "English";
      const detailLevel = body.detailLevel === "detailed" ? "detailed" : "concise";

      if (!imageBase64) {
        res.status(400).json({ error: "Missing camera image data." });
        return;
      }

      const ai = getAiClient();
      const systemInstruction =
        buildVisionSystemInstruction(language) +
        " If any hazard is present, set hasHazard to true and write a short, urgent, clear warning in hazardWarning.";

      let userPrompt = "";
      if (mode === "read") {
        userPrompt =
          "Read all visible text in this image aloud clearly and in logical reading order (signs, boards, labels, medicine strips, currency notes, menus, bus numbers, or documents). If it is a medicine strip or bill, highlight key numbers, expiry dates, or amounts clearly. If there is no readable text, say 'No readable text is visible right now.'";
      } else if (mode === "ask") {
        userPrompt = body.question
          ? `The user asks: "${body.question}". Answer this question directly and concisely based on what is visible in the camera frame. Mention any immediate safety hazard if relevant.`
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
                data: imageBase64,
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
                description:
                  "Natural spoken description or answer in the requested language, free of markdown.",
              },
              hasHazard: {
                type: Type.BOOLEAN,
                description:
                  "True if stairs, vehicles, wet floor, fire, holes, drop-offs, or collision hazards are detected.",
              },
              hazardWarning: {
                type: Type.STRING,
                description:
                  "Short urgent hazard alert if hasHazard is true, otherwise empty string.",
              },
              detectedItems: {
                type: Type.ARRAY,
                description: "Key detected items or text snippets with spatial position.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    position: {
                      type: Type.STRING,
                      description: "left, center, right, ahead, floor, etc.",
                    },
                    distance: {
                      type: Type.STRING,
                      description: "e.g., 2 steps away, arm's reach, far",
                    },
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
        spokenText:
          parsed.spokenText ||
          "I could not see clearly. Please hold the camera steady and try again.",
        hasHazard: Boolean(parsed.hasHazard),
        hazardWarning: parsed.hazardWarning || "",
        detectedItems: Array.isArray(parsed.detectedItems) ? parsed.detectedItems : [],
        timestamp: Date.now(),
        mode,
      });
    } catch (err: unknown) {
      const message = extractErrorMessage(err, "Failed to analyze camera frame.");
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const reqUrl = new URL(request.url ?? "/", `http://${request.headers.host || "localhost"}`);
    if (reqUrl.pathname === "/api/live") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    }
  });

  wss.on("connection", (clientWs: WebSocket, request: http.IncomingMessage) => {
    const reqUrl = new URL(request.url ?? "/", `http://${request.headers.host || "localhost"}`);
    const language = reqUrl.searchParams.get("lang")?.trim() || "English";

    let closed = false;
    let activeSession: Session | null = null;

    const safeSend = (payload: Record<string, unknown>) => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    let sessionPromise: Promise<Session | null>;
    try {
      const ai = getAiClient("v1beta");
      sessionPromise = ai.live
        .connect({
          model: "gemini-3.8-live",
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
                safeSend({ inputTranscript: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                safeSend({ outputTranscript: content.outputTranscription.text });
              }
              if (content?.interrupted) {
                safeSend({ interrupted: true });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  safeSend({ audio: part.inlineData.data });
                }
              }
            },
            onerror: (err: unknown) => {
              safeSend({
                error: extractErrorMessage(err, "Gemini Live session error."),
              });
            },
            onclose: () => {
              if (!closed && clientWs.readyState === WebSocket.OPEN) {
                clientWs.close();
              }
            },
          },
        })
        .then((session) => {
          if (closed) {
            try {
              session.close();
            } catch {
              // Ignore close errors
            }
            return null;
          }
          activeSession = session;
          safeSend({ ready: true });
          return session;
        })
        .catch((err: unknown) => {
          safeSend({
            error: extractErrorMessage(err, "Could not start Gemini Live Camera."),
          });
          if (!closed && clientWs.readyState === WebSocket.OPEN) {
            clientWs.close();
          }
          return null;
        });
    } catch (err: unknown) {
      safeSend({
        error: extractErrorMessage(err, "GEMINI_API_KEY is not configured."),
      });
      clientWs.close();
      return;
    }

    clientWs.on("message", async (rawData) => {
      if (closed) return;
      try {
        const msg = JSON.parse(rawData.toString()) as {
          audio?: string;
          video?: string;
          mimeType?: string;
          text?: string;
        };
        const session = activeSession ?? (await sessionPromise);
        if (!session || closed) return;

        if (msg.audio) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
          });
        }
        if (msg.video) {
          session.sendRealtimeInput({
            video: { data: msg.video, mimeType: msg.mimeType || "image/jpeg" },
          });
        }
        if (msg.text && msg.text.trim()) {
          session.sendClientContent({
            turns: [{ role: "user", parts: [{ text: msg.text.trim() }] }],
            turnComplete: true,
          });
        }
      } catch {
        // Ignore malformed client message
      }
    });

    clientWs.on("close", () => {
      closed = true;
      if (activeSession) {
        try {
          activeSession.close();
        } catch {
          // Ignore close errors
        }
        activeSession = null;
      } else {
        void sessionPromise.then((session) => {
          if (session) {
            try {
              session.close();
            } catch {
              // Ignore close errors
            }
          }
        });
      }
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`AI Vision server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
