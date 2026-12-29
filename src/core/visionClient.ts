import { GoogleGenAI } from "@google/genai";
import type { VisionAnalysisResult, VisionMode } from "../types/vision";

const LAST_RESULT_STORAGE_KEY = "aivision_last_text_result";
const API_KEY_STORAGE_KEY = "aivision_gemini_api_key";

export function getStoredApiKey(): string {
  try {
    return (localStorage.getItem(API_KEY_STORAGE_KEY) ?? "").trim();
  } catch {
    return "";
  }
}

export function saveStoredApiKey(apiKey: string): string {
  const cleaned = apiKey.trim();
  try {
    if (cleaned) {
      localStorage.setItem(API_KEY_STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(API_KEY_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  return cleaned;
}

export function clearStoredApiKey(): void {
  try {
    localStorage.removeItem(API_KEY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function buildVisionSystemInstruction(language: string): string {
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

export function saveLastTextResult(result: VisionAnalysisResult): void {
  // Privacy rule: Never store images or audio. Only cache the last plain text result
  // in localStorage so "Repeat" works even if connectivity drops offline.
  try {
    localStorage.setItem(LAST_RESULT_STORAGE_KEY, JSON.stringify(result));
  } catch {
    // Ignore storage quota errors
  }
}

export function getLastTextResult(): VisionAnalysisResult | null {
  try {
    const raw = localStorage.getItem(LAST_RESULT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as VisionAnalysisResult;
  } catch {
    return null;
  }
}

function formatGeminiError(err: unknown, fallback: string): string {
  let rawMessage = fallback;
  if (err instanceof Error && err.message) {
    rawMessage = err.message;
  } else if (typeof err === "object" && err !== null) {
    const rec = err as { message?: unknown; error?: { message?: unknown } };
    if (typeof rec.error?.message === "string" && rec.error.message) {
      rawMessage = rec.error.message;
    } else if (typeof rec.message === "string" && rec.message) {
      rawMessage = rec.message;
    }
  }
  const upper = rawMessage.toUpperCase();
  if (upper.includes("API_KEY_INVALID") || upper.includes("PERMISSION_DENIED")) {
    return "Your Gemini API key could not be verified. Please double-check the key in the top box.";
  }
  if (upper.includes("RESOURCE_EXHAUSTED") || upper.includes("429")) {
    return "Gemini rate limit or quota reached. Please wait a moment and try again.";
  }
  return rawMessage;
}

export async function analyzeFrame(params: {
  apiKey?: string;
  imageBase64: string;
  mimeType: string;
  mode: VisionMode;
  question?: string;
  language: string;
  detailLevel: "concise" | "detailed";
}): Promise<VisionAnalysisResult> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    const cached = getLastTextResult();
    return {
      spokenText: cached
        ? `You are offline. Camera AI needs an internet connection. Your last reading was: ${cached.spokenText}`
        : "You are currently offline. Live AI vision needs an internet connection, though voice tutorial, emergency mode, and settings still work.",
      hasHazard: false,
      hazardWarning: "",
      detectedItems: [],
      timestamp: Date.now(),
      mode: params.mode,
      fromOfflineCache: true,
    };
  }

  const key = (params.apiKey ?? getStoredApiKey()).trim();
  if (!key) {
    throw new Error("Please paste your Gemini API key in the box at the top of the screen first.");
  }

  const ai = new GoogleGenAI({ apiKey: key });

  const systemInstruction =
    buildVisionSystemInstruction(params.language) +
    " If any hazard is present, set hasHazard to true and write a short, urgent, clear warning in hazardWarning.";

  let userPrompt = "";
  if (params.mode === "read") {
    userPrompt =
      "Read all visible text in this image aloud clearly and in logical reading order (signs, boards, labels, medicine strips, currency notes, menus, bus numbers, or documents). If it is a medicine strip or bill, highlight key numbers, expiry dates, or amounts clearly. If there is no readable text, say 'No readable text is visible right now.'";
  } else if (params.mode === "ask") {
    userPrompt = params.question
      ? `The user asks: "${params.question}". Answer this question directly and concisely based on what is visible in the camera frame. Mention any immediate safety hazard if relevant.`
      : "Answer what the user is showing you clearly and concisely.";
  } else {
    userPrompt =
      params.detailLevel === "detailed"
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
          mime_type: params.mimeType,
          data: params.imageBase64,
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

    const result: VisionAnalysisResult = {
      spokenText:
        parsed.spokenText || "I could not see clearly. Please hold the camera steady and try again.",
      hasHazard: Boolean(parsed.hasHazard),
      hazardWarning: typeof parsed.hazardWarning === "string" ? parsed.hazardWarning : "",
      detectedItems: Array.isArray(parsed.detectedItems) ? parsed.detectedItems : [],
      timestamp: Date.now(),
      mode: params.mode,
    };

    saveLastTextResult(result);
    return result;
  } catch (err: unknown) {
    throw new Error(formatGeminiError(err, "Could not analyze this view."));
  }
}
