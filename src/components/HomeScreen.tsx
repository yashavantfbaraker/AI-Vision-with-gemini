import React from "react";
import {
  Camera,
  Eye,
  FileText,
  MessageCircleQuestion,
  Mic,
  Radio,
  ShieldAlert,
  Square,
  Volume2,
} from "lucide-react";
import type { AppSettings, VisionAnalysisResult, VisionMode } from "../types/vision";

interface HomeScreenProps {
  settings: AppSettings;
  activeMode: VisionMode;
  cameraActive: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  interimTranscript: string;
  lastResult: VisionAnalysisResult | null;
  statusMessage: string;
  onStartDescribe: () => void;
  onStartRead: () => void;
  onStartAsk: () => void;
  onStartGeminiLiveCamera: () => void;
  onOpenCamera: () => void;
  onTalkPressStart: () => void;
  onTalkPressEnd: () => void;
  onRepeatLast: () => void;
  onStopSpeaking: () => void;
  onTriggerEmergency: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  settings,
  activeMode,
  cameraActive,
  isListening,
  isSpeaking,
  interimTranscript,
  lastResult,
  statusMessage,
  onStartDescribe,
  onStartRead,
  onStartAsk,
  onStartGeminiLiveCamera,
  onOpenCamera,
  onTalkPressStart,
  onTalkPressEnd,
  onRepeatLast,
  onStopSpeaking,
  onTriggerEmergency,
}) => {
  const isHC = settings.theme === "high-contrast";

  const surfaceClass = isHC
    ? "bg-black border-2 border-yellow-400 text-white"
    : "bg-zinc-900 border border-zinc-800 text-zinc-100";

  const secondaryButtonClass = isHC
    ? "bg-black text-yellow-400 border-2 border-yellow-400 hover:bg-zinc-900"
    : "bg-zinc-900 text-zinc-50 border border-zinc-700 hover:bg-zinc-800";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left / Primary Action Column */}
      <div className="lg:col-span-7 space-y-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
            Gemini AI Camera &amp; Voice Guide
          </h1>
          <p className={`text-base ${isHC ? "text-yellow-200" : "text-zinc-400"}`}>
            Active mode:{" "}
            <strong className={isHC ? "text-yellow-400" : "text-zinc-100"}>
              {activeMode === "read"
                ? "Read Text"
                : activeMode === "ask"
                ? "Ask AI"
                : "Describe Surroundings"}
            </strong>
            . Hold anywhere on screen for {settings.longPressMs} ms to speak.
          </p>
        </div>

        {/* Featured Gemini Live AI Camera Launch Card */}
        <div
          data-no-gesture="true"
          className={`rounded-2xl p-5 border ${
            isHC
              ? "bg-black border-2 border-yellow-400 text-white"
              : "bg-zinc-900 border-amber-400/40 text-zinc-100"
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-lg font-extrabold flex items-center gap-2">
                <Radio
                  className={`w-5 h-5 ${isHC ? "text-yellow-400" : "text-amber-400"}`}
                  aria-hidden="true"
                />
                <span>Gemini Live AI Camera</span>
              </div>
              <p className={`mt-1 text-sm ${isHC ? "text-yellow-200" : "text-zinc-300"}`}>
                Real-time streaming camera and two-way Gemini voice conversation.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={onStartGeminiLiveCamera}
                className={`min-h-[60px] px-5 py-3 rounded-xl font-bold text-base flex items-center justify-center gap-2 ${
                  isHC
                    ? "bg-yellow-400 text-black hover:bg-yellow-300"
                    : "bg-amber-400 text-zinc-950 hover:bg-amber-300"
                }`}
              >
                <Radio className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Start Live AI Camera</span>
              </button>
              <button
                type="button"
                onClick={onOpenCamera}
                className={`min-h-[60px] px-4 py-3 rounded-xl font-bold text-base flex items-center justify-center gap-2 border ${secondaryButtonClass}`}
              >
                <Camera className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{cameraActive ? "View Camera" : "Open Camera"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* 3 Giant Primary Action Buttons (>= 84px height, accessible one-handed) */}
        <div className="space-y-4" data-no-gesture="true">
          <button
            type="button"
            onClick={onStartDescribe}
            className={`w-full min-h-[88px] px-6 py-5 rounded-2xl font-bold text-xl flex items-center justify-between gap-4 transition-transform active:scale-[0.99] text-left ${
              isHC
                ? "bg-yellow-400 text-black hover:bg-yellow-300"
                : "bg-amber-400 text-zinc-950 hover:bg-amber-300"
            }`}
          >
            <div className="flex items-center gap-4">
              <Eye className="w-8 h-8 shrink-0" aria-hidden="true" />
              <div>
                <div className="leading-snug">Describe Surroundings</div>
                <div className={`text-sm font-medium ${isHC ? "text-zinc-900" : "text-zinc-800"}`}>
                  People, obstacles, doors, stairs, and distance
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onStartRead}
            className={`w-full min-h-[88px] px-6 py-5 rounded-2xl font-bold text-xl flex items-center justify-between gap-4 transition-transform active:scale-[0.99] text-left ${secondaryButtonClass}`}
          >
            <div className="flex items-center gap-4">
              <FileText
                className={`w-8 h-8 shrink-0 ${isHC ? "text-yellow-400" : "text-amber-400"}`}
                aria-hidden="true"
              />
              <div>
                <div className="leading-snug">Read Text</div>
                <div className={`text-sm font-normal ${isHC ? "text-yellow-200" : "text-zinc-400"}`}>
                  Signs, medicine strips, currency, menus, documents
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onStartAsk}
            className={`w-full min-h-[88px] px-6 py-5 rounded-2xl font-bold text-xl flex items-center justify-between gap-4 transition-transform active:scale-[0.99] text-left ${secondaryButtonClass}`}
          >
            <div className="flex items-center gap-4">
              <MessageCircleQuestion
                className={`w-8 h-8 shrink-0 ${isHC ? "text-yellow-400" : "text-amber-400"}`}
                aria-hidden="true"
              />
              <div>
                <div className="leading-snug">Ask a Question</div>
                <div className={`text-sm font-normal ${isHC ? "text-yellow-200" : "text-zinc-400"}`}>
                  Point camera and ask anything about what is in view
                </div>
              </div>
            </div>
          </button>
        </div>

        {/* TalkBack/VoiceOver Safe "Hold to Talk" Fallback Button */}
        <div className="pt-2" data-no-gesture="true">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onTalkPressStart();
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              onTalkPressEnd();
            }}
            onPointerCancel={() => onTalkPressEnd()}
            onKeyDown={(e) => {
              if ((e.key === " " || e.key === "Enter") && !e.repeat) {
                e.preventDefault();
                onTalkPressStart();
              }
            }}
            onKeyUp={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                onTalkPressEnd();
              }
            }}
            aria-pressed={isListening}
            aria-label="Hold to talk. Press and hold to speak a voice command, release to process."
            className={`w-full min-h-[80px] px-6 py-5 rounded-2xl font-bold text-xl flex items-center justify-center gap-3 border-2 transition-colors ${
              isListening
                ? isHC
                  ? "bg-yellow-400 text-black border-white"
                  : "bg-emerald-500 text-zinc-950 border-emerald-300"
                : isHC
                ? "bg-zinc-950 text-yellow-400 border-yellow-400 hover:bg-zinc-900"
                : "bg-zinc-900 text-amber-300 border-amber-400/50 hover:bg-zinc-800"
            }`}
          >
            <Mic className="w-7 h-7 shrink-0" aria-hidden="true" />
            <span>{isListening ? "Listening... Release to Send" : "Hold to Talk"}</span>
          </button>
          {interimTranscript && (
            <p
              aria-live="polite"
              className={`mt-2 text-base font-medium px-2 ${
                isHC ? "text-yellow-300" : "text-amber-300"
              }`}
            >
              Heard: &ldquo;{interimTranscript}&rdquo;
            </p>
          )}
        </div>
      </div>

      {/* Right / Status, Last Answer & Gesture Quick Guide Column */}
      <div className="lg:col-span-5 space-y-4">
        <section aria-labelledby="last-spoken-heading" className={`rounded-2xl p-5 sm:p-6 ${surfaceClass}`}>
          <div className="flex items-center justify-between gap-3">
            <h2 id="last-spoken-heading" className="text-lg font-bold">
              Latest Voice Guidance
            </h2>
            <span className={`text-sm font-mono tabular-nums ${isHC ? "text-yellow-300" : "text-zinc-400"}`}>
              {lastResult
                ? new Date(lastResult.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                : "Ready"}
            </span>
          </div>

          <p
            aria-live="polite"
            className={`mt-3 text-lg leading-relaxed ${isHC ? "text-white" : "text-zinc-200"}`}
          >
            {lastResult?.spokenText || statusMessage}
          </p>

          {lastResult?.hasHazard && lastResult.hazardWarning && (
            <div
              role="alert"
              className={`mt-4 rounded-xl p-4 flex items-start gap-3 border ${
                isHC
                  ? "bg-yellow-400 text-black border-white font-bold"
                  : "bg-red-950/70 text-red-100 border-red-700"
              }`}
            >
              <ShieldAlert className="w-6 h-6 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-base font-semibold">{lastResult.hazardWarning}</p>
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-3" data-no-gesture="true">
            <button
              type="button"
              onClick={onRepeatLast}
              disabled={!lastResult}
              className={`flex-1 min-h-[60px] px-4 py-3 rounded-xl font-bold text-base flex items-center justify-center gap-2 border disabled:opacity-40 ${secondaryButtonClass}`}
            >
              <Volume2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Repeat Last</span>
            </button>

            {isSpeaking && (
              <button
                type="button"
                onClick={onStopSpeaking}
                className={`flex-1 min-h-[60px] px-4 py-3 rounded-xl font-bold text-base flex items-center justify-center gap-2 ${
                  isHC ? "bg-yellow-400 text-black" : "bg-red-600 text-white hover:bg-red-500"
                }`}
              >
                <Square className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Stop Voice</span>
              </button>
            )}
          </div>
        </section>

        {/* Full-Screen Gesture Pad Summary */}
        <section
          aria-labelledby="gesture-pad-heading"
          className={`rounded-2xl p-5 sm:p-6 ${surfaceClass}`}
        >
          <h2 id="gesture-pad-heading" className="text-lg font-bold">
            Touch Anywhere Gestures
          </h2>
          <p className={`mt-1 text-sm ${isHC ? "text-yellow-200" : "text-zinc-400"}`}>
            You can press and hold anywhere on the empty screen area without finding a button.
          </p>
          <ul className={`mt-4 space-y-2.5 text-base ${isHC ? "text-yellow-100" : "text-zinc-300"}`}>
            <li>
              <strong className={isHC ? "text-yellow-400" : "text-white"}>Hold {settings.longPressMs} ms:</strong>{" "}
              Start listening, or stop speaking if active.
            </li>
            <li>
              <strong className={isHC ? "text-yellow-400" : "text-white"}>Single tap:</strong> Repeat the last
              spoken answer.
            </li>
            <li>
              <strong className={isHC ? "text-yellow-400" : "text-white"}>Double tap:</strong> Switch between
              Describe and Read Text.
            </li>
            <li>
              <strong className={isHC ? "text-yellow-400" : "text-white"}>Hold 2 seconds:</strong> Emergency safety
              alert.
            </li>
          </ul>

          <div className="mt-5 pt-4 border-t border-zinc-800" data-no-gesture="true">
            <button
              type="button"
              onClick={onTriggerEmergency}
              className={`w-full min-h-[60px] px-4 py-3 rounded-xl font-bold text-base flex items-center justify-center gap-2 border ${
                isHC
                  ? "bg-black text-yellow-400 border-2 border-yellow-400 hover:bg-zinc-900"
                  : "bg-red-950/60 text-red-200 border-red-800 hover:bg-red-900/60"
              }`}
            >
              <ShieldAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Emergency Safety Alert</span>
            </button>
          </div>
        </section>

        <p className={`text-sm leading-relaxed px-1 ${isHC ? "text-yellow-200" : "text-zinc-400"}`}>
          Safety notice: AI Vision can make mistakes and does not replace a white cane, guide dog, or human help.
        </p>
      </div>
    </div>
  );
};
