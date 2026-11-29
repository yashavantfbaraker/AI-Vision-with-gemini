import React, { useRef, useState } from "react";
import {
  Camera,
  Eye,
  FileText,
  Flashlight,
  ImagePlus,
  Mic,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  Square,
  Volume2,
} from "lucide-react";
import type { CameraFacing } from "../core/cameraEngine";
import type { AppSettings, VisionAnalysisResult, VisionMode } from "../types/vision";

interface LiveCameraScreenProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  settings: AppSettings;
  mode: VisionMode;
  cameraActive: boolean;
  cameraFacing: CameraFacing;
  cameraError: string | null;
  hasTorch: boolean;
  torchOn: boolean;
  isAnalyzing: boolean;
  autoScanEnabled: boolean;
  geminiLiveActive: boolean;
  geminiLiveConnecting: boolean;
  liveAiTranscript: string;
  liveUserTranscript: string;
  isListening: boolean;
  isSpeaking: boolean;
  interimTranscript: string;
  lastResult: VisionAnalysisResult | null;
  onStopCameraAndReturn: () => void;
  onRestartCamera: () => void;
  onFlipCamera: () => void;
  onUploadPhoto: (file: File) => void;
  onCaptureNow: (overrideMode?: VisionMode, question?: string) => void;
  onToggleAutoScan: () => void;
  onToggleGeminiLive: () => void;
  onSendLiveText: (text: string) => void;
  onToggleTorch: () => void;
  onSwitchMode: (mode: VisionMode) => void;
  onTalkPressStart: () => void;
  onTalkPressEnd: () => void;
  onRepeatLast: () => void;
  onStopSpeaking: () => void;
}

export const LiveCameraScreen: React.FC<LiveCameraScreenProps> = ({
  videoRef,
  settings,
  mode,
  cameraActive,
  cameraFacing,
  cameraError,
  hasTorch,
  torchOn,
  isAnalyzing,
  autoScanEnabled,
  geminiLiveActive,
  geminiLiveConnecting,
  liveAiTranscript,
  liveUserTranscript,
  isListening,
  isSpeaking,
  interimTranscript,
  lastResult,
  onStopCameraAndReturn,
  onRestartCamera,
  onFlipCamera,
  onUploadPhoto,
  onCaptureNow,
  onToggleAutoScan,
  onToggleGeminiLive,
  onSendLiveText,
  onToggleTorch,
  onSwitchMode,
  onTalkPressStart,
  onTalkPressEnd,
  onRepeatLast,
  onStopSpeaking,
}) => {
  const [typedQuestion, setTypedQuestion] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isHC = settings.theme === "high-contrast";

  const surfaceClass = isHC
    ? "bg-black border-2 border-yellow-400 text-white"
    : "bg-zinc-900 border border-zinc-800 text-zinc-100";

  const secondaryBtnClass = isHC
    ? "bg-black text-yellow-400 border-2 border-yellow-400 hover:bg-zinc-900"
    : "bg-zinc-900 text-zinc-100 border border-zinc-700 hover:bg-zinc-800";

  const handleQuestionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = typedQuestion.trim();
    if (!trimmed) return;
    if (geminiLiveActive) {
      onSendLiveText(trimmed);
    } else {
      onCaptureNow("ask", trimmed);
    }
    setTypedQuestion("");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Live Gemini AI Camera Viewport + Controls */}
      <div className="lg:col-span-7 space-y-4">
        {/* Hazard Banner if detected */}
        {lastResult?.hasHazard && lastResult.hazardWarning && (
          <div
            role="alert"
            aria-live="assertive"
            className={`rounded-2xl p-4 sm:p-5 flex items-start gap-3 border-2 ${
              isHC
                ? "bg-yellow-400 text-black border-white"
                : "bg-red-950 text-red-50 border-red-500"
            }`}
          >
            <ShieldAlert className="w-7 h-7 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="text-lg font-extrabold">Safety Warning</div>
              <p className="text-base font-semibold mt-0.5">{lastResult.hazardWarning}</p>
            </div>
          </div>
        )}

        {/* Camera Frame Container */}
        <div
          className={`relative rounded-3xl overflow-hidden aspect-[4/3] sm:aspect-video bg-black border ${
            isHC ? "border-2 border-yellow-400" : "border-zinc-800"
          }`}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            aria-label="Gemini AI live camera view"
            className="w-full h-full object-cover"
          />

          {!cameraActive && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-zinc-950/95">
              <Camera className={`w-12 h-12 mb-3 ${isHC ? "text-yellow-400" : "text-zinc-400"}`} aria-hidden="true" />
              <p className="text-lg font-bold">
                {cameraError ? "Camera unavailable" : "Gemini AI Camera is paused"}
              </p>
              <p className={`mt-2 text-base max-w-md ${isHC ? "text-yellow-200" : "text-zinc-400"}`}>
                {cameraError || "Tap Start Camera to begin live Gemini AI vision, or upload a photo."}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3" data-no-gesture="true">
                <button
                  type="button"
                  onClick={onRestartCamera}
                  className={`min-h-[64px] px-6 py-4 rounded-2xl font-bold text-lg ${
                    isHC ? "bg-yellow-400 text-black" : "bg-amber-400 text-zinc-950 hover:bg-amber-300"
                  }`}
                >
                  Start Camera
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`min-h-[64px] px-6 py-4 rounded-2xl font-bold text-lg border flex items-center gap-2 ${secondaryBtnClass}`}
                >
                  <ImagePlus className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>Analyze Photo</span>
                </button>
              </div>
            </div>
          )}

          {/* Measured gradient scrim for mode & hardware controls */}
          {cameraActive && (
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm sm:text-base font-semibold text-white">
                {geminiLiveActive
                  ? "Gemini Live Camera Active"
                  : geminiLiveConnecting
                  ? "Connecting Gemini Live..."
                  : isAnalyzing
                  ? "Gemini AI analyzing frame..."
                  : mode === "read"
                  ? "Mode: Read Text"
                  : mode === "ask"
                  ? "Mode: Ask AI"
                  : "Mode: Describe Surroundings"}
              </div>
              <div className="flex items-center gap-2" data-no-gesture="true">
                <button
                  type="button"
                  onClick={onFlipCamera}
                  aria-label={`Switch camera. Currently ${cameraFacing === "environment" ? "rear" : "front"} camera`}
                  className="min-h-[48px] px-3.5 py-2 rounded-xl font-bold text-sm flex items-center gap-1.5 bg-zinc-900/90 text-white border border-zinc-600 hover:bg-zinc-800"
                >
                  <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{cameraFacing === "environment" ? "Rear" : "Front"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Upload or take a photo for Gemini AI analysis"
                  className="min-h-[48px] px-3.5 py-2 rounded-xl font-bold text-sm flex items-center gap-1.5 bg-zinc-900/90 text-white border border-zinc-600 hover:bg-zinc-800"
                >
                  <ImagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Photo</span>
                </button>
                {hasTorch && (
                  <button
                    type="button"
                    onClick={onToggleTorch}
                    aria-pressed={torchOn}
                    aria-label={torchOn ? "Turn flashlight off" : "Turn flashlight on"}
                    className={`min-h-[48px] px-3.5 py-2 rounded-xl font-bold text-sm flex items-center gap-1.5 ${
                      torchOn
                        ? "bg-yellow-400 text-black"
                        : "bg-zinc-900/90 text-white border border-zinc-600"
                    }`}
                  >
                    <Flashlight className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{torchOn ? "Light On" : "Light"}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onUploadPhoto(file);
              }
              e.target.value = "";
            }}
          />
        </div>

        {/* Real-Time Gemini Live Camera (Audio + 1 FPS Video Stream) */}
        <div data-no-gesture="true">
          <button
            type="button"
            onClick={onToggleGeminiLive}
            disabled={!cameraActive || geminiLiveConnecting}
            aria-pressed={geminiLiveActive}
            className={`w-full min-h-[76px] px-6 py-4 rounded-2xl font-extrabold text-lg flex items-center justify-center gap-3 border-2 transition-colors disabled:opacity-50 ${
              geminiLiveActive
                ? isHC
                  ? "bg-yellow-400 text-black border-white"
                  : "bg-emerald-500 text-zinc-950 border-emerald-300 hover:bg-emerald-400"
                : isHC
                ? "bg-black text-yellow-400 border-yellow-400 hover:bg-zinc-900"
                : "bg-zinc-900 text-amber-300 border-amber-400/60 hover:bg-zinc-800"
            }`}
          >
            <Radio className="w-6 h-6 shrink-0" aria-hidden="true" />
            <span>
              {geminiLiveConnecting
                ? "Connecting Gemini Live Camera..."
                : geminiLiveActive
                ? "Stop Gemini Live Voice + Video"
                : "Start Gemini Live (Real-Time Voice + Video)"}
            </span>
          </button>
        </div>

        {/* Big Stop / Pause Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-no-gesture="true">
          <button
            type="button"
            onClick={onStopCameraAndReturn}
            className={`min-h-[80px] px-6 py-4 rounded-2xl font-extrabold text-xl flex items-center justify-center gap-3 ${
              isHC
                ? "bg-yellow-400 text-black border-2 border-white"
                : "bg-red-600 text-white hover:bg-red-500"
            }`}
          >
            <Square className="w-7 h-7 shrink-0" aria-hidden="true" />
            <span>Stop Camera</span>
          </button>

          <button
            type="button"
            onClick={onToggleAutoScan}
            disabled={geminiLiveActive}
            aria-pressed={autoScanEnabled}
            className={`min-h-[80px] px-6 py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-3 border disabled:opacity-40 ${
              autoScanEnabled
                ? isHC
                  ? "bg-black text-yellow-400 border-2 border-yellow-400"
                  : "bg-zinc-800 text-amber-300 border-amber-400/50"
                : secondaryBtnClass
            }`}
          >
            {autoScanEnabled ? (
              <>
                <Pause className="w-6 h-6 shrink-0" aria-hidden="true" />
                <span>Pause Auto-Scan ({settings.continuousIntervalSec}s)</span>
              </>
            ) : (
              <>
                <Play className="w-6 h-6 shrink-0" aria-hidden="true" />
                <span>Resume Auto-Scan</span>
              </>
            )}
          </button>
        </div>

        {/* Instant Manual Capture & Mode Buttons */}
        <div className="grid grid-cols-2 gap-3" data-no-gesture="true">
          <button
            type="button"
            onClick={() => {
              onSwitchMode("describe");
              onCaptureNow("describe");
            }}
            disabled={!cameraActive || isAnalyzing || geminiLiveActive}
            className={`min-h-[72px] px-4 py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-2.5 disabled:opacity-50 ${
              mode === "describe"
                ? isHC
                  ? "bg-yellow-400 text-black"
                  : "bg-amber-400 text-zinc-950 hover:bg-amber-300"
                : secondaryBtnClass
            }`}
          >
            <Eye className="w-6 h-6 shrink-0" aria-hidden="true" />
            <span>Describe Now</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSwitchMode("read");
              onCaptureNow("read");
            }}
            disabled={!cameraActive || isAnalyzing || geminiLiveActive}
            className={`min-h-[72px] px-4 py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-2.5 disabled:opacity-50 ${
              mode === "read"
                ? isHC
                  ? "bg-yellow-400 text-black"
                  : "bg-amber-400 text-zinc-950 hover:bg-amber-300"
                : secondaryBtnClass
            }`}
          >
            <FileText className="w-6 h-6 shrink-0" aria-hidden="true" />
            <span>Read Text</span>
          </button>
        </div>
      </div>

      {/* Right: Spoken Guidance, Ask AI, and Spatial List */}
      <div className="lg:col-span-5 space-y-4">
        <section aria-labelledby="live-guidance-heading" className={`rounded-2xl p-5 sm:p-6 ${surfaceClass}`}>
          <div className="flex items-center justify-between gap-2">
            <h2 id="live-guidance-heading" className="text-lg font-bold">
              {geminiLiveActive ? "Gemini Live Stream" : "Spoken Output"}
            </h2>
            <span className={`text-sm font-mono tabular-nums ${isHC ? "text-yellow-300" : "text-zinc-400"}`}>
              {geminiLiveActive ? "Live Audio + Video" : isAnalyzing ? "Scanning..." : lastResult ? "Updated" : "Waiting"}
            </span>
          </div>

          {geminiLiveActive ? (
            <div className="mt-3 space-y-3" aria-live="polite">
              {liveUserTranscript && (
                <p className={`text-sm ${isHC ? "text-yellow-300" : "text-zinc-400"}`}>
                  You: {liveUserTranscript}
                </p>
              )}
              <p className={`text-lg leading-relaxed ${isHC ? "text-white" : "text-zinc-100"}`}>
                {liveAiTranscript ||
                  "Gemini Live Camera is watching and listening. Speak naturally or ask what is in front of you."}
              </p>
            </div>
          ) : (
            <p
              aria-live="polite"
              className={`mt-3 text-lg leading-relaxed ${isHC ? "text-white" : "text-zinc-100"}`}
            >
              {lastResult?.spokenText ||
                "Point the camera ahead. Tap Describe Now, Read Text, Start Gemini Live, or hold anywhere for 600 milliseconds."}
            </p>
          )}

          {!geminiLiveActive && (
            <div className="mt-4 flex flex-wrap gap-3" data-no-gesture="true">
              <button
                type="button"
                onClick={onRepeatLast}
                disabled={!lastResult}
                className={`flex-1 min-h-[60px] px-4 py-3 rounded-xl font-bold text-base flex items-center justify-center gap-2 disabled:opacity-40 ${secondaryBtnClass}`}
              >
                <Volume2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Repeat</span>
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
                  <span>Stop Speech</span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* Ask a Question: Voice Hold + Typed Input Fallback */}
        <section
          aria-labelledby="ask-ai-heading"
          className={`rounded-2xl p-5 sm:p-6 space-y-4 ${surfaceClass}`}
          data-no-gesture="true"
        >
          <h2 id="ask-ai-heading" className="text-lg font-bold">
            Ask Gemini About This View
          </h2>

          {!geminiLiveActive && (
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
              className={`w-full min-h-[72px] px-5 py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-3 border-2 ${
                isListening
                  ? isHC
                    ? "bg-yellow-400 text-black border-white"
                    : "bg-emerald-500 text-zinc-950 border-emerald-300"
                  : isHC
                  ? "bg-black text-yellow-400 border-yellow-400"
                  : "bg-zinc-950 text-amber-300 border-amber-400/50 hover:bg-zinc-800"
              }`}
            >
              <Mic className="w-6 h-6 shrink-0" aria-hidden="true" />
              <span>{isListening ? "Listening... Release to Ask" : "Hold to Ask by Voice"}</span>
            </button>
          )}

          {interimTranscript && (
            <p className={`text-base font-medium ${isHC ? "text-yellow-300" : "text-amber-300"}`}>
              Heard: &ldquo;{interimTranscript}&rdquo;
            </p>
          )}

          <form onSubmit={handleQuestionSubmit} className="flex gap-2">
            <label htmlFor="ask-question-input" className="sr-only">
              Type a question about what is in front of the camera
            </label>
            <input
              id="ask-question-input"
              type="text"
              value={typedQuestion}
              onChange={(e) => setTypedQuestion(e.target.value)}
              placeholder="Or type: What color is this?"
              className={`flex-1 min-h-[60px] px-4 py-3 rounded-xl text-base border ${
                isHC
                  ? "bg-black text-white border-yellow-400 placeholder:text-yellow-200/70"
                  : "bg-zinc-950 text-zinc-100 border-zinc-700 placeholder:text-zinc-500"
              }`}
            />
            <button
              type="submit"
              disabled={(!cameraActive && !geminiLiveActive) || isAnalyzing || !typedQuestion.trim()}
              aria-label="Send typed question"
              className={`min-h-[60px] min-w-[60px] px-4 rounded-xl font-bold flex items-center justify-center disabled:opacity-40 ${
                isHC ? "bg-yellow-400 text-black" : "bg-amber-400 text-zinc-950 hover:bg-amber-300"
              }`}
            >
              <Send className="w-5 h-5" aria-hidden="true" />
            </button>
          </form>
        </section>

        {/* Detected Spatial Objects List */}
        {!geminiLiveActive && lastResult && lastResult.detectedItems.length > 0 && (
          <section aria-labelledby="detected-items-heading" className={`rounded-2xl p-5 sm:p-6 ${surfaceClass}`}>
            <h2 id="detected-items-heading" className="text-lg font-bold">
              Detected Items
            </h2>
            <ul className="mt-3 divide-y divide-zinc-800">
              {lastResult.detectedItems.map((item, idx) => (
                <li key={`${item.label}-${idx}`} className="py-2.5 flex items-baseline justify-between gap-4">
                  <span className="font-semibold text-base">{item.label}</span>
                  <span
                    className={`text-sm font-mono tabular-nums text-right ${
                      isHC ? "text-yellow-300" : "text-zinc-400"
                    }`}
                  >
                    {item.position} · {item.distance}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className={`text-sm leading-relaxed px-1 ${isHC ? "text-yellow-200" : "text-zinc-400"}`}>
          Safety notice: AI Vision can make mistakes and does not replace a white cane, guide dog, or human help.
        </p>
      </div>
    </div>
  );
};
