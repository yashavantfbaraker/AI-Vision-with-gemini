import React, { useState } from "react";
import { Download } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";
import type { ThemeMode } from "../types/vision";

interface PWAInstallButtonProps {
  theme: ThemeMode;
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ theme, compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  const isHC = theme === "high-contrast";

  if (isInstallable) {
    return (
      <button
        type="button"
        data-no-gesture="true"
        onClick={() => void install()}
        aria-label="Install AI Vision app to your home screen"
        className={
          compact
            ? `min-h-[48px] px-4 py-2 rounded-xl font-semibold text-sm flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                isHC
                  ? "bg-yellow-400 text-black hover:bg-yellow-300"
                  : "bg-amber-400 text-zinc-950 hover:bg-amber-300"
              }`
            : `w-full min-h-[64px] px-6 py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-3 transition-colors ${
                isHC
                  ? "bg-yellow-400 text-black border-2 border-yellow-300 hover:bg-yellow-300"
                  : "bg-amber-400 text-zinc-950 hover:bg-amber-300"
              }`
        }
      >
        <Download className="w-5 h-5 shrink-0" aria-hidden="true" />
        <span>Install AI Vision App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          data-no-gesture="true"
          onClick={() => setShowIOSGuide(true)}
          aria-label="How to install AI Vision on iPhone or iPad"
          className={
            compact
              ? `min-h-[48px] px-4 py-2 rounded-xl font-semibold text-sm flex items-center gap-2 whitespace-nowrap shrink-0 border transition-colors ${
                  isHC
                    ? "bg-black text-yellow-400 border-yellow-400 hover:bg-zinc-900"
                    : "bg-zinc-900 text-zinc-100 border-zinc-700 hover:bg-zinc-800"
                }`
              : `w-full min-h-[64px] px-6 py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-3 border transition-colors ${
                  isHC
                    ? "bg-black text-yellow-400 border-2 border-yellow-400 hover:bg-zinc-900"
                    : "bg-zinc-900 text-zinc-100 border-zinc-700 hover:bg-zinc-800"
                }`
          }
        >
          <Download className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>Install on iPhone</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            data-no-gesture="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          >
            <div
              className={`w-full max-w-md rounded-2xl p-6 border ${
                isHC
                  ? "bg-black text-yellow-300 border-2 border-yellow-400"
                  : "bg-zinc-900 text-zinc-100 border-zinc-700"
              }`}
            >
              <h2 id="ios-install-title" className="text-xl font-bold">
                Add AI Vision to Home Screen
              </h2>
              <ol className="mt-4 space-y-3 text-base leading-relaxed list-decimal list-inside">
                <li>Tap the Share button in Safari&apos;s toolbar.</li>
                <li>Scroll down and tap Add to Home Screen.</li>
                <li>Tap Add so you can open AI Vision with one tap or Siri.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className={`mt-6 w-full min-h-[60px] rounded-xl font-bold text-base ${
                  isHC
                    ? "bg-yellow-400 text-black"
                    : "bg-amber-400 text-zinc-950 hover:bg-amber-300"
                }`}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
