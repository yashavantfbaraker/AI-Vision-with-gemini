import React from "react";
import { ShieldCheck, Volume2, Camera } from "lucide-react";
import type { ThemeMode } from "../types/vision";

interface PrivacyOnboardingProps {
  theme: ThemeMode;
  onAcceptAndStart: () => void;
  onReadAloud: () => void;
}

export const PrivacyOnboarding: React.FC<PrivacyOnboardingProps> = ({
  theme,
  onAcceptAndStart,
  onReadAloud,
}) => {
  const isHC = theme === "high-contrast";

  return (
    <section
      aria-labelledby="privacy-heading"
      data-no-gesture="true"
      className={`rounded-3xl p-6 sm:p-8 border ${
        isHC
          ? "bg-black border-2 border-yellow-400 text-white"
          : "bg-zinc-900 border-zinc-800 text-zinc-100"
      }`}
    >
      <div className="flex items-start gap-4">
        <div
          className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
            isHC ? "bg-yellow-400 text-black" : "bg-amber-400/15 text-amber-300"
          }`}
        >
          <ShieldCheck className="w-7 h-7" aria-hidden="true" />
        </div>
        <div>
          <h2 id="privacy-heading" className="text-2xl font-bold tracking-tight">
            Privacy and Safety Notice
          </h2>
          <p className={`mt-2 text-base leading-relaxed ${isHC ? "text-yellow-100" : "text-zinc-300"}`}>
            AI Vision uses your rear camera to describe what is ahead and your microphone to hear your voice commands.
          </p>
        </div>
      </div>

      <div
        className={`mt-5 rounded-2xl p-4 sm:p-5 space-y-3 text-base leading-relaxed border ${
          isHC
            ? "bg-zinc-950 border-yellow-400/60 text-yellow-200"
            : "bg-zinc-950/70 border-zinc-800 text-zinc-300"
        }`}
      >
        <p>
          <strong className={isHC ? "text-yellow-400" : "text-white"}>Privacy first:</strong>{" "}
          Your camera images and voice are processed in real time and deleted immediately. Nothing is stored or saved by default.
        </p>
        <p>
          <strong className={isHC ? "text-yellow-400" : "text-white"}>Safety reminder:</strong>{" "}
          AI Vision can make mistakes and does not replace a white cane, guide dog, or human assistance.
        </p>
      </div>

      <div className="mt-6 flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          onClick={onAcceptAndStart}
          className={`flex-1 min-h-[68px] px-6 py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-3 transition-transform active:scale-[0.99] ${
            isHC
              ? "bg-yellow-400 text-black hover:bg-yellow-300"
              : "bg-amber-400 text-zinc-950 hover:bg-amber-300"
          }`}
        >
          <Camera className="w-6 h-6 shrink-0" aria-hidden="true" />
          <span>Allow Camera & Start</span>
        </button>

        <button
          type="button"
          onClick={onReadAloud}
          className={`min-h-[68px] px-6 py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-3 border transition-colors ${
            isHC
              ? "bg-black text-yellow-400 border-2 border-yellow-400 hover:bg-zinc-900"
              : "bg-zinc-800 text-zinc-100 border-zinc-700 hover:bg-zinc-700"
          }`}
        >
          <Volume2 className="w-6 h-6 shrink-0" aria-hidden="true" />
          <span>Read Notice Aloud</span>
        </button>
      </div>
    </section>
  );
};
