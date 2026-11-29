import { SUPPORTED_LANGUAGES } from "./languages";

export interface SpeakOptions {
  text: string;
  languageCode: string;
  rate: number;
  pitch: number;
  voiceURI?: string;
  enabled: boolean;
  priority?: "normal" | "urgent";
  onStart?: () => void;
  onEnd?: () => void;
}

export type ParsedVoiceCommand =
  | { type: "describe" }
  | { type: "read" }
  | { type: "repeat" }
  | { type: "slower" }
  | { type: "faster" }
  | { type: "stop" }
  | { type: "help" }
  | { type: "emergency" }
  | { type: "settings" }
  | { type: "language"; languageCode: string; languageName: string }
  | { type: "ask"; question: string };

export function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  return window.speechSynthesis.getVoices();
}

export function stopSpeaking(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export function isCurrentlySpeaking(): boolean {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    return window.speechSynthesis.speaking;
  }
  return false;
}

export function speakText(options: SpeakOptions): void {
  if (!options.enabled || !options.text.trim()) {
    options.onEnd?.();
    return;
  }
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    options.onEnd?.();
    return;
  }

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(options.text);
  utterance.lang = options.languageCode;
  utterance.rate = Math.min(2.0, Math.max(0.5, options.rate));
  utterance.pitch = Math.min(1.5, Math.max(0.6, options.pitch));

  const voices = window.speechSynthesis.getVoices();
  if (options.voiceURI) {
    const exact = voices.find((v) => v.voiceURI === options.voiceURI);
    if (exact) utterance.voice = exact;
  } else {
    const langPrefix = options.languageCode.split("-")[0]?.toLowerCase() ?? "en";
    const match =
      voices.find((v) => v.lang.toLowerCase() === options.languageCode.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
    if (match) utterance.voice = match;
  }

  utterance.onstart = () => options.onStart?.();
  utterance.onend = () => options.onEnd?.();
  utterance.onerror = () => options.onEnd?.();

  window.speechSynthesis.speak(utterance);
}

export function parseVoiceCommand(transcript: string): ParsedVoiceCommand {
  const clean = transcript.trim().toLowerCase();
  if (!clean) return { type: "describe" };

  if (
    clean === "stop" ||
    clean.includes("stop talking") ||
    clean.includes("stop speaking") ||
    clean.includes("be quiet") ||
    clean === "quiet" ||
    clean === "cancel" ||
    clean === "ruko" ||
    clean === "band karo"
  ) {
    return { type: "stop" };
  }

  if (clean.includes("emergency") || clean.includes("sos") || clean.includes("help me")) {
    return { type: "emergency" };
  }

  if (
    clean.includes("read again") ||
    clean === "repeat" ||
    clean.includes("say again") ||
    clean.includes("repeat that")
  ) {
    return { type: "repeat" };
  }

  if (clean.includes("read slower") || clean.includes("speak slower") || clean === "slower") {
    return { type: "slower" };
  }

  if (clean.includes("read faster") || clean.includes("speak faster") || clean === "faster") {
    return { type: "faster" };
  }

  // Check language switch commands
  for (const lang of SUPPORTED_LANGUAGES) {
    const switched =
      clean.includes(`switch to ${lang.name.toLowerCase()}`) ||
      clean.includes(`speak ${lang.name.toLowerCase()}`) ||
      clean.includes(`language ${lang.name.toLowerCase()}`) ||
      lang.voiceKeywords.some((kw) => clean === kw || clean === `use ${kw}`);
    if (switched) {
      return { type: "language", languageCode: lang.code, languageName: lang.name };
    }
  }

  if (
    clean === "help" ||
    clean.includes("tutorial") ||
    clean.includes("how to use") ||
    clean.includes("gestures")
  ) {
    return { type: "help" };
  }

  if (clean === "settings" || clean.includes("open settings")) {
    return { type: "settings" };
  }

  if (
    clean.includes("read this") ||
    clean.includes("read text") ||
    clean.includes("read aloud") ||
    clean.includes("read label") ||
    clean.includes("read sign") ||
    clean.includes("what does this say") ||
    clean.includes("what is written")
  ) {
    return { type: "read" };
  }

  if (
    clean.includes("what is in front") ||
    clean.includes("what's in front") ||
    clean.includes("describe") ||
    clean.includes("look around") ||
    clean.includes("surroundings") ||
    clean === "scan"
  ) {
    return { type: "describe" };
  }

  return { type: "ask", question: transcript.trim() };
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

export class VoiceListener {
  private recognition: SpeechRecognitionLike | null = null;
  private latestTranscript = "";
  private active = false;

  start(
    languageCode: string,
    callbacks: {
      onInterim?: (text: string) => void;
      onFinal: (text: string) => void;
      onError: (message: string) => void;
      onEnd?: () => void;
    }
  ): boolean {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecognitionCtor) {
      callbacks.onError("Voice recognition is not supported in this browser. You can type or tap a button instead.");
      return false;
    }

    this.stop();
    this.latestTranscript = "";
    this.active = true;

    const rec = new RecognitionCtor();
    rec.lang = languageCode;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let finalized = false;

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      let combined = "";
      let isFinal = false;
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        if (res && res[0]) {
          combined += res[0].transcript;
          if (res.isFinal) isFinal = true;
        }
      }
      this.latestTranscript = combined.trim();
      callbacks.onInterim?.(this.latestTranscript);
      if (isFinal && this.latestTranscript && !finalized) {
        finalized = true;
        this.active = false;
        callbacks.onFinal(this.latestTranscript);
      }
    };

    rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
      this.active = false;
      if (event.error === "no-speech") {
        callbacks.onError("I did not hear anything. Hold to try again.");
      } else if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        callbacks.onError("Microphone permission is needed for voice commands.");
      } else if (event.error !== "aborted") {
        callbacks.onError(`Voice recognition error: ${event.error}`);
      }
    };

    rec.onend = () => {
      const wasActive = this.active;
      this.active = false;
      if (wasActive && this.latestTranscript && !finalized) {
        finalized = true;
        callbacks.onFinal(this.latestTranscript);
      }
      callbacks.onEnd?.();
    };

    try {
      rec.start();
      this.recognition = rec;
      return true;
    } catch {
      this.active = false;
      callbacks.onError("Could not start microphone listening.");
      return false;
    }
  }

  stopAndCommit(): string {
    const transcript = this.latestTranscript;
    if (this.recognition && this.active) {
      try {
        this.recognition.stop();
      } catch {
        // Ignore stop errors
      }
    }
    return transcript;
  }

  stop(): void {
    this.active = false;
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch {
        // Ignore abort errors
      }
      this.recognition = null;
    }
  }

  isListening(): boolean {
    return this.active;
  }
}
