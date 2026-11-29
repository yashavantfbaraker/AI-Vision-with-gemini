// Synthesizes crisp, zero-latency audio confirmation earcons via Web Audio API.
// Works completely offline with no external MP3/WAV asset downloads.

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = "sine",
  gainValue = 0.16,
  delaySec = 0
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playCameraStartSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(440, 0.09, "sine", 0.14, 0);
  playTone(660, 0.14, "sine", 0.14, 0.1);
}

export function playPhotoCapturedSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(880, 0.05, "triangle", 0.12, 0);
  playTone(1174, 0.07, "triangle", 0.1, 0.055);
}

export function playListenStartSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(523.25, 0.08, "sine", 0.16, 0);
  playTone(783.99, 0.12, "sine", 0.16, 0.08);
}

export function playListenStopSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(783.99, 0.08, "sine", 0.14, 0);
  playTone(493.88, 0.12, "sine", 0.14, 0.08);
}

export function playHazardAlertSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(880, 0.13, "sawtooth", 0.14, 0);
  playTone(622.25, 0.15, "sawtooth", 0.14, 0.15);
  playTone(880, 0.18, "sawtooth", 0.15, 0.32);
}

export function playEmergencyAlertSound(enabled: boolean): void {
  if (!enabled) return;
  for (let i = 0; i < 3; i++) {
    const offset = i * 0.28;
    playTone(987.77, 0.12, "square", 0.12, offset);
    playTone(739.99, 0.12, "square", 0.12, offset + 0.13);
  }
}

export function playErrorSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(300, 0.14, "triangle", 0.16, 0);
  playTone(220, 0.2, "triangle", 0.16, 0.16);
}

export function playModeSwitchSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(587.33, 0.07, "sine", 0.14, 0);
  playTone(880, 0.09, "sine", 0.14, 0.08);
}
