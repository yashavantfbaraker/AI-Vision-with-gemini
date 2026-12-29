import type { VisionAnalysisResult, VisionMode } from "../types/vision";

const LAST_RESULT_STORAGE_KEY = "aivision_last_text_result";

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

export async function analyzeFrame(params: {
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

  const response = await fetch("/api/vision/analyze", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      imageBase64: params.imageBase64,
      mimeType: params.mimeType,
      mode: params.mode,
      question: params.question,
      language: params.language,
      detailLevel: params.detailLevel,
    }),
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Non-JSON response
  }

  if (!response.ok) {
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof (payload as { error?: unknown }).error === "string"
        ? (payload as { error: string }).error
        : "Could not analyze this camera view.";
    throw new Error(message);
  }

  const parsed = payload as {
    spokenText?: string;
    hasHazard?: boolean;
    hazardWarning?: string;
    detectedItems?: Array<{ label: string; position: string; distance: string }>;
    timestamp?: number;
    mode?: VisionMode;
  };

  const result: VisionAnalysisResult = {
    spokenText:
      parsed.spokenText || "I could not see clearly. Please hold the camera steady and try again.",
    hasHazard: Boolean(parsed.hasHazard),
    hazardWarning: parsed.hazardWarning || "",
    detectedItems: Array.isArray(parsed.detectedItems) ? parsed.detectedItems : [],
    timestamp: typeof parsed.timestamp === "number" ? parsed.timestamp : Date.now(),
    mode: parsed.mode ?? params.mode,
  };

  saveLastTextResult(result);
  return result;
}
