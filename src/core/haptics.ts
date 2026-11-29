export type HapticPattern =
  | "tap"
  | "doubleTap"
  | "longPress"
  | "listenStart"
  | "listenStop"
  | "hazard"
  | "emergency"
  | "capture";

const PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 25,
  doubleTap: [30, 50, 30],
  longPress: 65,
  listenStart: [40, 40, 80],
  listenStop: 50,
  capture: 35,
  hazard: [120, 70, 120, 70, 160],
  emergency: [200, 100, 200, 100, 300],
};

export function triggerHaptic(pattern: HapticPattern, enabled: boolean): void {
  if (!enabled) return;
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(PATTERNS[pattern]);
    } catch {
      // Ignore environments where vibration is blocked
    }
  }
}
