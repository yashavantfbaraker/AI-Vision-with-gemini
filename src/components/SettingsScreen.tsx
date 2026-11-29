import React from "react";
import { Volume2 } from "lucide-react";
import { SUPPORTED_LANGUAGES } from "../core/languages";
import { PWAInstallButton } from "./PWAInstallButton";
import type { AppSettings, FontScale, ThemeMode } from "../types/vision";

interface SettingsScreenProps {
  settings: AppSettings;
  voices: SpeechSynthesisVoice[];
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onTestVoice: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  voices,
  onUpdateSettings,
  onTestVoice,
}) => {
  const isHC = settings.theme === "high-contrast";

  const cardClass = isHC
    ? "bg-black border-2 border-yellow-400 text-white rounded-2xl p-5 sm:p-6"
    : "bg-zinc-900 border border-zinc-800 text-zinc-100 rounded-2xl p-5 sm:p-6";

  const controlClass = isHC
    ? "w-full min-h-[60px] px-4 py-3 rounded-xl bg-black text-yellow-300 border-2 border-yellow-400 text-base font-semibold"
    : "w-full min-h-[60px] px-4 py-3 rounded-xl bg-zinc-950 text-zinc-100 border border-zinc-700 text-base font-medium";

  const filteredVoices = voices.filter((v) => {
    const prefix = settings.languageCode.split("-")[0]?.toLowerCase() ?? "en";
    return v.lang.toLowerCase().startsWith(prefix);
  });
  const displayVoices = filteredVoices.length > 0 ? filteredVoices : voices;

  return (
    <div className="space-y-6" data-no-gesture="true">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Settings</h1>
        <p className={`mt-1 text-base ${isHC ? "text-yellow-200" : "text-zinc-400"}`}>
          Adjust speech, language, contrast, vibration, and gesture timing.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Voice & Language */}
        <section aria-labelledby="voice-settings-heading" className={`${cardClass} space-y-5`}>
          <h2 id="voice-settings-heading" className="text-xl font-bold">
            Voice and Language
          </h2>

          <div>
            <label htmlFor="setting-language" className="block text-base font-semibold mb-2">
              Spoken Language
            </label>
            <select
              id="setting-language"
              value={settings.languageCode}
              onChange={(e) => onUpdateSettings({ languageCode: e.target.value, voiceURI: "" })}
              className={controlClass}
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name} ({lang.nativeName})
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="setting-rate" className="text-base font-semibold">
                Voice Speed
              </label>
              <span className="font-mono tabular-nums text-base font-bold">
                {settings.speechRate.toFixed(1)}x
              </span>
            </div>
            <input
              id="setting-rate"
              type="range"
              min="0.6"
              max="1.8"
              step="0.1"
              value={settings.speechRate}
              onChange={(e) => onUpdateSettings({ speechRate: Number(e.target.value) })}
              className="w-full h-10 accent-yellow-400 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="setting-pitch" className="text-base font-semibold">
                Voice Pitch
              </label>
              <span className="font-mono tabular-nums text-base font-bold">
                {settings.speechPitch.toFixed(1)}
              </span>
            </div>
            <input
              id="setting-pitch"
              type="range"
              min="0.7"
              max="1.4"
              step="0.1"
              value={settings.speechPitch}
              onChange={(e) => onUpdateSettings({ speechPitch: Number(e.target.value) })}
              className="w-full h-10 accent-yellow-400 cursor-pointer"
            />
          </div>

          <div>
            <label htmlFor="setting-voice" className="block text-base font-semibold mb-2">
              Voice Selection
            </label>
            <select
              id="setting-voice"
              value={settings.voiceURI}
              onChange={(e) => onUpdateSettings({ voiceURI: e.target.value })}
              className={controlClass}
            >
              <option value="">Automatic Best Voice</option>
              {displayVoices.map((voice) => (
                <option key={voice.voiceURI} value={voice.voiceURI}>
                  {voice.name} ({voice.lang})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="setting-detail" className="block text-base font-semibold mb-2">
              Description Detail
            </label>
            <select
              id="setting-detail"
              value={settings.detailLevel}
              onChange={(e) =>
                onUpdateSettings({ detailLevel: e.target.value === "detailed" ? "detailed" : "concise" })
              }
              className={controlClass}
            >
              <option value="concise">Concise (1-2 short sentences, fastest)</option>
              <option value="detailed">Detailed (2-4 sentences with extra context)</option>
            </select>
          </div>

          <button
            type="button"
            onClick={onTestVoice}
            className={`w-full min-h-[64px] px-5 py-4 rounded-xl font-bold text-lg flex items-center justify-center gap-3 ${
              isHC ? "bg-yellow-400 text-black" : "bg-amber-400 text-zinc-950 hover:bg-amber-300"
            }`}
          >
            <Volume2 className="w-6 h-6 shrink-0" aria-hidden="true" />
            <span>Test Voice Settings</span>
          </button>
        </section>

        {/* Display, Gestures & Camera */}
        <div className="space-y-6">
          <section aria-labelledby="display-settings-heading" className={`${cardClass} space-y-5`}>
            <h2 id="display-settings-heading" className="text-xl font-bold">
              Display and Contrast
            </h2>

            <div>
              <span className="block text-base font-semibold mb-2">Color Theme</span>
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    { value: "dark", label: "Calm Dark" },
                    { value: "high-contrast", label: "Black & Yellow" },
                  ] as Array<{ value: ThemeMode; label: string }>
                ).map((opt) => {
                  const active = settings.theme === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onUpdateSettings({ theme: opt.value })}
                      aria-pressed={active}
                      className={`min-h-[64px] px-4 py-3 rounded-xl font-bold text-base border transition-colors ${
                        active
                          ? isHC
                            ? "bg-yellow-400 text-black border-white"
                            : "bg-amber-400 text-zinc-950 border-amber-300"
                          : isHC
                          ? "bg-black text-yellow-400 border-yellow-400"
                          : "bg-zinc-950 text-zinc-200 border-zinc-700 hover:bg-zinc-800"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-base font-semibold mb-2">Text Size</span>
              <div className="grid grid-cols-3 gap-3">
                {(
                  [
                    { value: "normal", label: "Normal" },
                    { value: "large", label: "Large" },
                    { value: "xlarge", label: "Extra" },
                  ] as Array<{ value: FontScale; label: string }>
                ).map((opt) => {
                  const active = settings.fontScale === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onUpdateSettings({ fontScale: opt.value })}
                      aria-pressed={active}
                      className={`min-h-[60px] px-3 py-3 rounded-xl font-bold text-base border transition-colors ${
                        active
                          ? isHC
                            ? "bg-yellow-400 text-black border-white"
                            : "bg-amber-400 text-zinc-950 border-amber-300"
                          : isHC
                          ? "bg-black text-yellow-400 border-yellow-400"
                          : "bg-zinc-950 text-zinc-200 border-zinc-700 hover:bg-zinc-800"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section aria-labelledby="gesture-settings-heading" className={`${cardClass} space-y-5`}>
            <h2 id="gesture-settings-heading" className="text-xl font-bold">
              Touch, Haptics and Camera
            </h2>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="setting-longpress" className="text-base font-semibold">
                  Long-Press Duration
                </label>
                <span className="font-mono tabular-nums text-base font-bold">
                  {settings.longPressMs} ms
                </span>
              </div>
              <input
                id="setting-longpress"
                type="range"
                min="400"
                max="1200"
                step="100"
                value={settings.longPressMs}
                onChange={(e) => onUpdateSettings({ longPressMs: Number(e.target.value) })}
                className="w-full h-10 accent-yellow-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="setting-interval" className="text-base font-semibold">
                  Auto-Scan Interval
                </label>
                <span className="font-mono tabular-nums text-base font-bold">
                  {settings.continuousIntervalSec} sec
                </span>
              </div>
              <input
                id="setting-interval"
                type="range"
                min="3"
                max="12"
                step="1"
                value={settings.continuousIntervalSec}
                onChange={(e) => onUpdateSettings({ continuousIntervalSec: Number(e.target.value) })}
                className="w-full h-10 accent-yellow-400 cursor-pointer"
              />
            </div>

            {[
              {
                key: "vibrationEnabled" as const,
                label: "Vibration Feedback",
                desc: "Vibrate on long-press and hazard alerts",
              },
              {
                key: "soundEffectsEnabled" as const,
                label: "Confirmation Beeps",
                desc: "Audio tones for camera, listening, and alerts",
              },
              {
                key: "ttsEnabled" as const,
                label: "Built-in Spoken Voice",
                desc: "Disable if using TalkBack or VoiceOver exclusively",
              },
              {
                key: "autoStartCamera" as const,
                label: "Auto-Start Camera on Open",
                desc: "Start rear camera immediately when app launches",
              },
            ].map((toggle) => {
              const checked = settings[toggle.key];
              return (
                <button
                  key={toggle.key}
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  onClick={() => onUpdateSettings({ [toggle.key]: !checked })}
                  className={`w-full min-h-[68px] px-4 py-3 rounded-xl border flex items-center justify-between gap-4 text-left ${
                    isHC
                      ? "bg-black border-yellow-400 text-white"
                      : "bg-zinc-950 border-zinc-800 text-zinc-100 hover:bg-zinc-800/70"
                  }`}
                >
                  <div>
                    <div className="text-base font-bold">{toggle.label}</div>
                    <div className={`text-sm ${isHC ? "text-yellow-200" : "text-zinc-400"}`}>
                      {toggle.desc}
                    </div>
                  </div>
                  <span
                    className={`min-w-[68px] py-2 px-3 rounded-lg text-center font-bold text-sm ${
                      checked
                        ? isHC
                          ? "bg-yellow-400 text-black"
                          : "bg-amber-400 text-zinc-950"
                        : "bg-zinc-800 text-zinc-300"
                    }`}
                  >
                    {checked ? "ON" : "OFF"}
                  </span>
                </button>
              );
            })}

            <PWAInstallButton theme={settings.theme} />
          </section>
        </div>
      </div>
    </div>
  );
};
