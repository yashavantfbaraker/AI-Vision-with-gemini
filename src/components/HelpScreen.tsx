import React from "react";
import { Play, Square, Smartphone, Hand, Mic, ShieldCheck } from "lucide-react";
import type { AppSettings } from "../types/vision";

interface HelpScreenProps {
  settings: AppSettings;
  isTutorialPlaying: boolean;
  onPlayTutorial: () => void;
  onStopTutorial: () => void;
}

export const HelpScreen: React.FC<HelpScreenProps> = ({
  settings,
  isTutorialPlaying,
  onPlayTutorial,
  onStopTutorial,
}) => {
  const isHC = settings.theme === "high-contrast";

  const cardClass = isHC
    ? "bg-black border-2 border-yellow-400 text-white rounded-2xl p-5 sm:p-6"
    : "bg-zinc-900 border border-zinc-800 text-zinc-100 rounded-2xl p-5 sm:p-6";

  return (
    <div className="space-y-6" data-no-gesture="true">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Help and Voice Tutorial
          </h1>
          <p className={`mt-1 text-base ${isHC ? "text-yellow-200" : "text-zinc-400"}`}>
            Learn touch gestures, voice commands, and Android hardware button setup.
          </p>
        </div>

        <button
          type="button"
          onClick={isTutorialPlaying ? onStopTutorial : onPlayTutorial}
          className={`min-h-[68px] px-6 py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-3 shrink-0 ${
            isTutorialPlaying
              ? isHC
                ? "bg-yellow-400 text-black"
                : "bg-red-600 text-white hover:bg-red-500"
              : isHC
              ? "bg-yellow-400 text-black"
              : "bg-amber-400 text-zinc-950 hover:bg-amber-300"
          }`}
        >
          {isTutorialPlaying ? (
            <>
              <Square className="w-6 h-6 shrink-0" aria-hidden="true" />
              <span>Stop Voice Tutorial</span>
            </>
          ) : (
            <>
              <Play className="w-6 h-6 shrink-0" aria-hidden="true" />
              <span>Play Voice Tutorial</span>
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gestures */}
        <section aria-labelledby="help-gestures-heading" className={`${cardClass} space-y-4`}>
          <div className="flex items-center gap-3">
            <Hand className={`w-6 h-6 ${isHC ? "text-yellow-400" : "text-amber-400"}`} aria-hidden="true" />
            <h2 id="help-gestures-heading" className="text-xl font-bold">
              Screen Gestures
            </h2>
          </div>

          <ul className="space-y-3 text-base leading-relaxed">
            <li>
              <strong>Hold anywhere ({settings.longPressMs} ms):</strong> On Home, starts voice listening (&ldquo;I&apos;m listening&rdquo;). In Camera mode, describes what is in front of you right away. While AI is speaking, stops speech immediately.
            </li>
            <li>
              <strong>Release after holding:</strong> Stops listening and runs your voice command (push-to-talk).
            </li>
            <li>
              <strong>Single tap:</strong> Repeats the last spoken answer.
            </li>
            <li>
              <strong>Double tap:</strong> Switches between Describe Surroundings and Read Text.
            </li>
            <li>
              <strong>Hold for 2 seconds:</strong> Activates Emergency Safety Mode with repeated hazard alerts and help instructions.
            </li>
            <li>
              <strong>TalkBack / VoiceOver:</strong> Every action has a large visible button including the &ldquo;Hold to Talk&rdquo; button.
            </li>
          </ul>
        </section>

        {/* Voice Commands */}
        <section aria-labelledby="help-voice-heading" className={`${cardClass} space-y-4`}>
          <div className="flex items-center gap-3">
            <Mic className={`w-6 h-6 ${isHC ? "text-yellow-400" : "text-amber-400"}`} aria-hidden="true" />
            <h2 id="help-voice-heading" className="text-xl font-bold">
              Voice Commands
            </h2>
          </div>

          <ul className="space-y-3 text-base leading-relaxed">
            <li>
              <strong>&ldquo;What&apos;s in front of me?&rdquo;</strong> — Describes people, objects, doors, stairs, and distances.
            </li>
            <li>
              <strong>&ldquo;Read this&rdquo;</strong> — Reads boards, medicine labels, bills, menus, or bus numbers aloud.
            </li>
            <li>
              <strong>&ldquo;Read again&rdquo; / &ldquo;Read slower&rdquo;</strong> — Repeats the answer or slows down speech speed.
            </li>
            <li>
              <strong>&ldquo;Stop&rdquo;</strong> — Stops speaking or pauses scanning right away.
            </li>
            <li>
              <strong>&ldquo;Switch to Hindi / Kannada / Tamil / Telugu&rdquo;</strong> — Changes spoken language by voice.
            </li>
            <li>
              <strong>Ask anything:</strong> &ldquo;What color is this shirt?&rdquo; or &ldquo;Is this road clear?&rdquo;
            </li>
          </ul>
        </section>

        {/* Privacy & Safety */}
        <section aria-labelledby="help-privacy-heading" className={`${cardClass} space-y-3`}>
          <div className="flex items-center gap-3">
            <ShieldCheck className={`w-6 h-6 ${isHC ? "text-yellow-400" : "text-amber-400"}`} aria-hidden="true" />
            <h2 id="help-privacy-heading" className="text-xl font-bold">
              Privacy and Safety
            </h2>
          </div>
          <p className="text-base leading-relaxed">
            Camera frames are compressed on your device and sent directly from your browser to Google Gemini using the API key saved locally in your browser. There is no backend server, and images or audio recordings are never stored by AI Vision.
          </p>
          <p className={`text-base font-semibold leading-relaxed ${isHC ? "text-yellow-300" : "text-amber-300"}`}>
            Important: AI Vision can make mistakes and does not replace a white cane, guide dog, or human help. Always use primary mobility aids when walking or crossing streets.
          </p>
        </section>

        {/* Android Capacitor & Physical Buttons Phase */}
        <section aria-labelledby="help-android-heading" className={`${cardClass} space-y-3`}>
          <div className="flex items-center gap-3">
            <Smartphone className={`w-6 h-6 ${isHC ? "text-yellow-400" : "text-amber-400"}`} aria-hidden="true" />
            <h2 id="help-android-heading" className="text-xl font-bold">
              Android APK &amp; Volume Buttons
            </h2>
          </div>
          <p className="text-base leading-relaxed">
            Web browsers cannot read hardware Volume or Power buttons, so hardware button support is isolated in{" "}
            <code className="font-mono text-sm">src/plugins/nativeButtonBridge.ts</code> for Capacitor Android builds:
          </p>
          <ul className="space-y-2 text-sm sm:text-base leading-relaxed">
            <li>
              <strong>Volume Up/Down long press:</strong> Fires <code className="font-mono">volumeLongPress</code> to start listening or describe surroundings.
            </li>
            <li>
              <strong>Volume double press:</strong> Fires <code className="font-mono">volumeDoublePress</code> to trigger Read Text mode.
            </li>
            <li>
              <strong>Lock-screen &amp; Google Assistant launch:</strong> Deep links <code className="font-mono">/?action=describe</code> and <code className="font-mono">/?action=read</code> are pre-wired in the PWA manifest and Capacitor bridge.
            </li>
            <li>
              <strong>Desktop test shortcut:</strong> Press <code className="font-mono">F9</code> (hold or double-press) to simulate volume buttons.
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
};
