export type VisionMode = "describe" | "read" | "ask";

export type AppScreen = "home" | "camera" | "settings" | "help";

export type ThemeMode = "dark" | "high-contrast";

export type FontScale = "normal" | "large" | "xlarge";

export interface DetectedItem {
  label: string;
  position: string;
  distance: string;
}

export interface VisionAnalysisResult {
  spokenText: string;
  hasHazard: boolean;
  hazardWarning: string;
  detectedItems: DetectedItem[];
  timestamp: number;
  mode: VisionMode;
  fromOfflineCache?: boolean;
}

export interface AppSettings {
  languageCode: string;
  speechRate: number;
  speechPitch: number;
  voiceURI: string;
  theme: ThemeMode;
  fontScale: FontScale;
  vibrationEnabled: boolean;
  soundEffectsEnabled: boolean;
  ttsEnabled: boolean;
  longPressMs: number;
  autoStartCamera: boolean;
  continuousIntervalSec: number;
  detailLevel: "concise" | "detailed";
  privacyAccepted: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  languageCode: "en-IN",
  speechRate: 1.0,
  speechPitch: 1.0,
  voiceURI: "",
  theme: "dark",
  fontScale: "large",
  vibrationEnabled: true,
  soundEffectsEnabled: true,
  ttsEnabled: true,
  longPressMs: 600,
  autoStartCamera: true,
  continuousIntervalSec: 5,
  detailLevel: "concise",
  privacyAccepted: false,
};
