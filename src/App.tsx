import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Eye,
  EyeOff,
  HelpCircle,
  Home,
  KeyRound,
  Settings as SettingsIcon,
  WifiOff,
} from "lucide-react";
import {
  playCameraStartSound,
  playEmergencyAlertSound,
  playErrorSound,
  playHazardAlertSound,
  playListenStartSound,
  playListenStopSound,
  playModeSwitchSound,
  playPhotoCapturedSound,
} from "./core/audioFeedback";
import {
  captureCompressedFrame,
  compressImageFile,
  setCameraTorch,
  startCameraStream,
  stopCameraStream,
  type CameraFacing,
} from "./core/cameraEngine";
import { GeminiLiveCameraSession } from "./core/geminiLiveClient";
import { triggerHaptic } from "./core/haptics";
import { getLanguageByCode } from "./core/languages";
import {
  getAvailableVoices,
  isCurrentlySpeaking,
  parseVoiceCommand,
  speakText,
  stopSpeaking,
  VoiceListener,
} from "./core/speechEngine";
import {
  analyzeFrame,
  clearStoredApiKey,
  getLastTextResult,
  getStoredApiKey,
  saveStoredApiKey,
} from "./core/visionClient";
import { HelpScreen } from "./components/HelpScreen";
import { HomeScreen } from "./components/HomeScreen";
import { LiveCameraScreen } from "./components/LiveCameraScreen";
import { PrivacyOnboarding } from "./components/PrivacyOnboarding";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { SettingsScreen } from "./components/SettingsScreen";
import { useGestureController } from "./hooks/useGestureController";
import { useOnlineStatus } from "./hooks/useOnlineStatus";
import { registerNativeButtonBridge } from "./plugins/nativeButtonBridge";
import {
  DEFAULT_SETTINGS,
  type AppScreen,
  type AppSettings,
  type VisionAnalysisResult,
  type VisionMode,
} from "./types/vision";

const SETTINGS_STORAGE_KEY = "aivision_settings_v1";

function loadSavedSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSavedSettings());
  const [screen, setScreen] = useState<AppScreen>("home");
  const [mode, setMode] = useState<VisionMode>("describe");

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<CameraFacing>("environment");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [autoScanEnabled, setAutoScanEnabled] = useState(false);
  const [geminiLiveActive, setGeminiLiveActive] = useState(false);
  const [geminiLiveConnecting, setGeminiLiveConnecting] = useState(false);
  const [liveAiTranscript, setLiveAiTranscript] = useState("");
  const [liveUserTranscript, setLiveUserTranscript] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isTutorialPlaying, setIsTutorialPlaying] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [statusMessage, setStatusMessage] = useState(
    "Hold anywhere for 600 milliseconds to talk, or choose an option."
  );
  const [lastResult, setLastResult] = useState<VisionAnalysisResult | null>(() => getLastTextResult());
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [apiKey, setApiKey] = useState<string>(() => getStoredApiKey());
  const [showApiKey, setShowApiKey] = useState(false);

  const isOnline = useOnlineStatus();
  const isHC = settings.theme === "high-contrast";
  const currentLang = getLanguageByCode(settings.languageCode);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const voiceListenerRef = useRef<VoiceListener>(new VoiceListener());
  const liveSessionRef = useRef<GeminiLiveCameraSession>(new GeminiLiveCameraSession());
  const isAnalyzingRef = useRef(false);
  const stoppedSpeechOnHoldRef = useRef(false);
  const holdStartedListeningRef = useRef(false);
  const hasGreetedRef = useRef(false);
  const apiKeyInputRef = useRef<HTMLInputElement | null>(null);

  // Persist settings and apply font scaling
  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const scale =
      settings.fontScale === "xlarge" ? "1.28" : settings.fontScale === "large" ? "1.12" : "1";
    document.documentElement.style.setProperty("--app-font-scale", scale);
  }, [settings.fontScale]);

  // Load SpeechSynthesis voices
  useEffect(() => {
    const refreshVoices = () => setVoices(getAvailableVoices());
    refreshVoices();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.addEventListener("voiceschanged", refreshVoices);
      return () => window.speechSynthesis.removeEventListener("voiceschanged", refreshVoices);
    }
    return undefined;
  }, []);

  const speak = useCallback(
    (text: string, overrideRate?: number, overrideLangCode?: string) => {
      setStatusMessage(text);
      speakText({
        text,
        languageCode: overrideLangCode ?? settings.languageCode,
        rate: overrideRate ?? settings.speechRate,
        pitch: settings.speechPitch,
        voiceURI: settings.voiceURI || undefined,
        enabled: settings.ttsEnabled,
        onStart: () => setIsSpeaking(true),
        onEnd: () => {
          setIsSpeaking(false);
          setIsTutorialPlaying(false);
        },
      });
    },
    [
      settings.languageCode,
      settings.speechRate,
      settings.speechPitch,
      settings.voiceURI,
      settings.ttsEnabled,
    ]
  );

  const handleStopSpeaking = useCallback(() => {
    stopSpeaking();
    setIsSpeaking(false);
    setIsTutorialPlaying(false);
    setAutoScanEnabled(false);
  }, []);

  // Camera lifecycle
  const startCamera = useCallback(
    async (overrideFacing?: CameraFacing): Promise<boolean> => {
      const targetFacing = overrideFacing ?? cameraFacing;
      if (streamRef.current && !overrideFacing) {
        if (videoRef.current && videoRef.current.srcObject !== streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
        }
        setCameraActive(true);
        setCameraError(null);
        return true;
      }

      if (streamRef.current) {
        stopCameraStream(streamRef.current);
        streamRef.current = null;
      }

      try {
        const { stream, hasTorch: torchAvailable, facing } = await startCameraStream(targetFacing);
        streamRef.current = stream;
        setCameraFacing(facing);
        setHasTorch(torchAvailable);
        setCameraActive(true);
        setCameraError(null);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        playCameraStartSound(settings.soundEffectsEnabled);
        return true;
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : "Camera permission was denied. Please allow camera access in your browser settings.";
        setCameraActive(false);
        setCameraError(msg);
        playErrorSound(settings.soundEffectsEnabled);
        speak(msg);
        return false;
      }
    },
    [cameraFacing, settings.soundEffectsEnabled, speak]
  );

  const stopCamera = useCallback(() => {
    liveSessionRef.current.stop();
    setGeminiLiveActive(false);
    setGeminiLiveConnecting(false);
    setAutoScanEnabled(false);
    setTorchOn(false);
    stopCameraStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  // Re-attach active MediaStream whenever switching to camera view
  useEffect(() => {
    if (screen === "camera" && streamRef.current && videoRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [screen]);

  // Cleanup camera on unmount
  useEffect(() => {
    return () => {
      liveSessionRef.current.stop();
      stopCameraStream(streamRef.current);
      voiceListenerRef.current.stop();
      stopSpeaking();
    };
  }, []);

  // Capture & analyze frame
  const captureAndAnalyze = useCallback(
    async (targetMode?: VisionMode, question?: string) => {
      if (isAnalyzingRef.current) return;
      const activeMode = targetMode ?? mode;

      if (!streamRef.current) {
        const started = await startCamera();
        if (!started) return;
        // Wait briefly for first video frame to decode
        await new Promise((r) => setTimeout(r, 450));
      }

      const videoEl = videoRef.current;
      if (!videoEl) {
        speak("Camera preview is opening. Try again in one moment.");
        return;
      }

      const frame = captureCompressedFrame(videoEl);
      if (!frame) {
        speak("Waiting for camera image. Please hold steady.");
        return;
      }

      isAnalyzingRef.current = true;
      setIsAnalyzing(true);
      playPhotoCapturedSound(settings.soundEffectsEnabled);
      triggerHaptic("capture", settings.vibrationEnabled);

      try {
        const result = await analyzeFrame({
          apiKey,
          imageBase64: frame.base64,
          mimeType: frame.mimeType,
          mode: activeMode,
          question,
          language: currentLang.promptLanguage,
          detailLevel: settings.detailLevel,
        });

        setLastResult(result);

        if (result.hasHazard) {
          playHazardAlertSound(settings.soundEffectsEnabled);
          triggerHaptic("hazard", settings.vibrationEnabled);
          const combined = result.hazardWarning
            ? `${result.hazardWarning} ${result.spokenText}`
            : result.spokenText;
          speak(combined);
        } else {
          speak(result.spokenText);
        }
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : "Could not analyze this view.";
        playErrorSound(settings.soundEffectsEnabled);
        speak(errMsg);
      } finally {
        isAnalyzingRef.current = false;
        setIsAnalyzing(false);
      }
    },
    [
      apiKey,
      mode,
      startCamera,
      settings.soundEffectsEnabled,
      settings.vibrationEnabled,
      settings.detailLevel,
      currentLang.promptLanguage,
      speak,
    ]
  );

  // Continuous auto-scan loop in Live Camera mode
  useEffect(() => {
    if (screen !== "camera" || !autoScanEnabled || !cameraActive || geminiLiveActive) return;
    const intervalMs = Math.max(3, settings.continuousIntervalSec) * 1000;
    const id = window.setInterval(() => {
      if (!isAnalyzingRef.current && !isCurrentlySpeaking() && !voiceListenerRef.current.isListening()) {
        void captureAndAnalyze(mode);
      }
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [
    screen,
    autoScanEnabled,
    cameraActive,
    geminiLiveActive,
    settings.continuousIntervalSec,
    mode,
    captureAndAnalyze,
  ]);

  const startGeminiLiveSession = useCallback(async () => {
    if (!apiKey.trim()) {
      const msg = "Please paste your Gemini API key in the box at the top of the screen first.";
      playErrorSound(settings.soundEffectsEnabled);
      speak(msg);
      apiKeyInputRef.current?.focus();
      return;
    }

    setScreen("camera");
    setAutoScanEnabled(false);
    stopSpeaking();
    setIsSpeaking(false);

    if (!streamRef.current) {
      const ok = await startCamera();
      if (!ok) return;
      await new Promise((r) => setTimeout(r, 350));
    }

    setGeminiLiveConnecting(true);
    setLiveAiTranscript("");
    setLiveUserTranscript("");

    await liveSessionRef.current.start(
      () => videoRef.current,
      currentLang.promptLanguage,
      {
        onReady: () => {
          setGeminiLiveConnecting(false);
          setGeminiLiveActive(true);
          playListenStartSound(settings.soundEffectsEnabled);
          triggerHaptic("listenStart", settings.vibrationEnabled);
        },
        onInputTranscript: (text) => {
          setLiveUserTranscript((prev) => (prev + " " + text).trim().slice(-240));
        },
        onOutputTranscript: (text) => {
          setLiveAiTranscript((prev) => (prev + text).slice(-600));
        },
        onError: (msg) => {
          setGeminiLiveConnecting(false);
          setGeminiLiveActive(false);
          playErrorSound(settings.soundEffectsEnabled);
          speak(msg);
        },
        onClose: () => {
          setGeminiLiveConnecting(false);
          setGeminiLiveActive(false);
        },
      },
      apiKey
    );
  }, [
    apiKey,
    startCamera,
    currentLang.promptLanguage,
    settings.soundEffectsEnabled,
    settings.vibrationEnabled,
    speak,
  ]);

  const stopGeminiLiveSession = useCallback(() => {
    liveSessionRef.current.stop();
    setGeminiLiveConnecting(false);
    setGeminiLiveActive(false);
    playListenStopSound(settings.soundEffectsEnabled);
    speak("Gemini Live Camera stopped.");
  }, [settings.soundEffectsEnabled, speak]);

  const handleUploadPhoto = useCallback(
    async (file: File) => {
      if (isAnalyzingRef.current) return;
      isAnalyzingRef.current = true;
      setIsAnalyzing(true);
      playPhotoCapturedSound(settings.soundEffectsEnabled);
      try {
        const frame = await compressImageFile(file);
        const result = await analyzeFrame({
          apiKey,
          imageBase64: frame.base64,
          mimeType: frame.mimeType,
          mode,
          language: currentLang.promptLanguage,
          detailLevel: settings.detailLevel,
        });
        setLastResult(result);
        if (result.hasHazard) {
          playHazardAlertSound(settings.soundEffectsEnabled);
          triggerHaptic("hazard", settings.vibrationEnabled);
          speak(result.hazardWarning ? `${result.hazardWarning} ${result.spokenText}` : result.spokenText);
        } else {
          speak(result.spokenText);
        }
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : "Could not analyze that photo.";
        playErrorSound(settings.soundEffectsEnabled);
        speak(errMsg);
      } finally {
        isAnalyzingRef.current = false;
        setIsAnalyzing(false);
      }
    },
    [
      apiKey,
      mode,
      currentLang.promptLanguage,
      settings.detailLevel,
      settings.soundEffectsEnabled,
      settings.vibrationEnabled,
      speak,
    ]
  );

  // Repeat last result
  const handleRepeatLast = useCallback(() => {
    triggerHaptic("tap", settings.vibrationEnabled);
    if (lastResult) {
      const fullText = lastResult.hasHazard && lastResult.hazardWarning
        ? `${lastResult.hazardWarning} ${lastResult.spokenText}`
        : lastResult.spokenText;
      speak(fullText);
    } else {
      speak("Nothing has been described yet. Hold anywhere for half a second to ask, or tap Describe Surroundings.");
    }
  }, [lastResult, settings.vibrationEnabled, speak]);

  // Emergency mode (2s hold or button/voice)
  const handleTriggerEmergency = useCallback(() => {
    setAutoScanEnabled(false);
    playEmergencyAlertSound(settings.soundEffectsEnabled);
    triggerHaptic("emergency", settings.vibrationEnabled);
    const extraHazard = lastResult?.hasHazard && lastResult.hazardWarning
      ? ` Last detected hazard: ${lastResult.hazardWarning}.`
      : "";
    speak(`${currentLang.emergencyText}${extraHazard}`);
  }, [settings.soundEffectsEnabled, settings.vibrationEnabled, lastResult, currentLang.emergencyText, speak]);

  // Voice Tutorial
  const handlePlayTutorial = useCallback(() => {
    setIsTutorialPlaying(true);
    speak(
      "Welcome to AI Vision. Here is how to use the app with touch or voice. " +
        "To speak a command from Home, press and hold anywhere on the screen for half a second until you feel a vibration, then speak and release. " +
        "You can say: What's in front of me, Read this, Read again, Read slower, Switch to Hindi, or Stop. " +
        "In live camera mode, holding anywhere immediately describes what is in front of you. " +
        "Single tap anywhere to repeat the last answer. Double tap to switch between Describe Surroundings and Read Text. " +
        "Hold for two seconds anytime for Emergency Safety Mode. " +
        "Important safety notice: AI Vision can make mistakes and does not replace a white cane, guide dog, or human help."
    );
  }, [speak]);

  // Process spoken voice transcript
  const processSpokenTranscript = useCallback(
    (transcript: string) => {
      const cmd = parseVoiceCommand(transcript);
      switch (cmd.type) {
        case "stop":
          handleStopSpeaking();
          speak(currentLang.stoppedLabel);
          break;
        case "emergency":
          handleTriggerEmergency();
          break;
        case "repeat":
          handleRepeatLast();
          break;
        case "slower": {
          const nextRate = Math.max(0.6, Number((settings.speechRate - 0.2).toFixed(1)));
          updateSettings({ speechRate: nextRate });
          speak(lastResult?.spokenText || "Reading slower.", nextRate);
          break;
        }
        case "faster": {
          const nextRate = Math.min(1.8, Number((settings.speechRate + 0.2).toFixed(1)));
          updateSettings({ speechRate: nextRate });
          speak(lastResult?.spokenText || "Reading faster.", nextRate);
          break;
        }
        case "language": {
          const nextLang = getLanguageByCode(cmd.languageCode);
          updateSettings({ languageCode: nextLang.code, voiceURI: "" });
          speak(`Language set to ${nextLang.name}.`, settings.speechRate, nextLang.code);
          break;
        }
        case "help":
          setScreen("help");
          handlePlayTutorial();
          break;
        case "settings":
          setScreen("settings");
          speak("Opened Settings.");
          break;
        case "read":
          setMode("read");
          setScreen("camera");
          setAutoScanEnabled(false);
          speak(currentLang.readingLabel);
          void captureAndAnalyze("read");
          break;
        case "describe":
          setMode("describe");
          setScreen("camera");
          speak(currentLang.describeLabel);
          void captureAndAnalyze("describe");
          break;
        case "ask":
          setMode("ask");
          setScreen("camera");
          setAutoScanEnabled(false);
          void captureAndAnalyze("ask", cmd.question);
          break;
      }
    },
    [
      handleStopSpeaking,
      currentLang,
      speak,
      handleTriggerEmergency,
      handleRepeatLast,
      settings.speechRate,
      updateSettings,
      lastResult,
      handlePlayTutorial,
      captureAndAnalyze,
    ]
  );

  // Push-to-Talk listening start/end
  const startVoiceListening = useCallback(() => {
    stopSpeaking();
    setIsSpeaking(false);
    setInterimTranscript("");
    playListenStartSound(settings.soundEffectsEnabled);
    triggerHaptic("listenStart", settings.vibrationEnabled);

    const started = voiceListenerRef.current.start(settings.languageCode, {
      onInterim: (text) => setInterimTranscript(text),
      onFinal: (finalText) => {
        setIsListening(false);
        setInterimTranscript("");
        processSpokenTranscript(finalText);
      },
      onError: (msg) => {
        setIsListening(false);
        setInterimTranscript("");
        playErrorSound(settings.soundEffectsEnabled);
        speak(msg);
      },
      onEnd: () => {
        setIsListening(false);
      },
    });

    if (started) {
      setIsListening(true);
      setStatusMessage(currentLang.listeningLabel);
    }
  }, [
    settings.soundEffectsEnabled,
    settings.vibrationEnabled,
    settings.languageCode,
    currentLang.listeningLabel,
    processSpokenTranscript,
    speak,
  ]);

  const stopVoiceListening = useCallback(() => {
    if (!voiceListenerRef.current.isListening()) return;
    playListenStopSound(settings.soundEffectsEnabled);
    voiceListenerRef.current.stopAndCommit();
    setIsListening(false);
  }, [settings.soundEffectsEnabled]);

  // First-open auto-start camera & greeting (when privacy is accepted)
  useEffect(() => {
    if (hasGreetedRef.current) return;
    if (!settings.privacyAccepted) return;
    hasGreetedRef.current = true;

    if (settings.autoStartCamera) {
      void startCamera().then((ok) => {
        if (ok) {
          speak(`${currentLang.greeting} ${currentLang.safetyReminder}`);
        }
      });
    } else {
      speak(`${currentLang.greeting} ${currentLang.safetyReminder}`);
    }
  }, [settings.privacyAccepted, settings.autoStartCamera, startCamera, speak, currentLang]);

  // Native Capacitor hardware button & deep-link shortcuts
  useEffect(() => {
    return registerNativeButtonBridge({
      onVolumeLongPress: () => {
        triggerHaptic("longPress", settings.vibrationEnabled);
        if (isCurrentlySpeaking()) {
          handleStopSpeaking();
          speak(currentLang.stoppedLabel);
        } else if (screen === "camera") {
          void captureAndAnalyze("describe");
        } else {
          startVoiceListening();
        }
      },
      onVolumeDoublePress: () => {
        triggerHaptic("doubleTap", settings.vibrationEnabled);
        setMode("read");
        setScreen("camera");
        void captureAndAnalyze("read");
      },
      onShortcutAction: (action) => {
        if (action === "emergency") {
          handleTriggerEmergency();
        } else if (action === "read") {
          setMode("read");
          setScreen("camera");
          void captureAndAnalyze("read");
        } else if (action === "ask") {
          setMode("ask");
          setScreen("camera");
          startVoiceListening();
        } else {
          setMode("describe");
          setScreen("camera");
          void captureAndAnalyze("describe");
        }
      },
    });
  }, [
    settings.vibrationEnabled,
    screen,
    handleStopSpeaking,
    speak,
    currentLang.stoppedLabel,
    captureAndAnalyze,
    startVoiceListening,
    handleTriggerEmergency,
  ]);

  // Full-screen Gesture Controller
  const { gestureProps, longPressActive } = useGestureController({
    longPressMs: settings.longPressMs,
    emergencyHoldMs: 2000,
    moveCancelPx: 20,
    onLongPressStart: () => {
      stoppedSpeechOnHoldRef.current = false;
      holdStartedListeningRef.current = false;
      triggerHaptic("longPress", settings.vibrationEnabled);

      if (isCurrentlySpeaking()) {
        stoppedSpeechOnHoldRef.current = true;
        handleStopSpeaking();
        playListenStopSound(settings.soundEffectsEnabled);
        speak(currentLang.stoppedLabel);
        return;
      }

      if (screen === "camera") {
        void captureAndAnalyze(mode);
        return;
      }

      holdStartedListeningRef.current = true;
      startVoiceListening();
    },
    onLongPressRelease: () => {
      if (holdStartedListeningRef.current && !stoppedSpeechOnHoldRef.current) {
        holdStartedListeningRef.current = false;
        stopVoiceListening();
      }
    },
    onEmergencyHold: () => {
      holdStartedListeningRef.current = false;
      voiceListenerRef.current.stop();
      setIsListening(false);
      handleTriggerEmergency();
    },
    onSingleTap: () => {
      handleRepeatLast();
    },
    onDoubleTap: () => {
      triggerHaptic("doubleTap", settings.vibrationEnabled);
      playModeSwitchSound(settings.soundEffectsEnabled);
      setMode((prev) => {
        const next: VisionMode = prev === "read" ? "describe" : "read";
        speak(next === "read" ? "Switched to Read Text mode." : "Switched to Describe Surroundings mode.");
        return next;
      });
    },
  });

  // Action handlers for UI buttons
  const handleStartDescribe = () => {
    setMode("describe");
    setScreen("camera");
    setAutoScanEnabled(true);
    void captureAndAnalyze("describe");
  };

  const handleStartRead = () => {
    setMode("read");
    setScreen("camera");
    setAutoScanEnabled(false);
    void captureAndAnalyze("read");
  };

  const handleStartAsk = () => {
    setMode("ask");
    setScreen("camera");
    setAutoScanEnabled(false);
    void startCamera();
    speak("Camera ready. Hold the Ask button or type your question.");
  };

  const handleToggleTorch = async () => {
    const next = !torchOn;
    const ok = await setCameraTorch(streamRef.current, next);
    if (ok) {
      setTorchOn(next);
      speak(next ? "Flashlight on." : "Flashlight off.");
    }
  };

  const handleAcceptPrivacyAndStart = () => {
    updateSettings({ privacyAccepted: true });
    hasGreetedRef.current = true;
    setMode("describe");
    setScreen("camera");
    setAutoScanEnabled(true);
    void startCamera().then((ok) => {
      if (ok) {
        speak(`${currentLang.greeting} ${currentLang.safetyReminder}`);
        void captureAndAnalyze("describe");
      }
    });
  };

  const handleReadPrivacyAloud = () => {
    speak(
      "Privacy and Safety Notice. AI Vision uses your rear camera to describe what is in front of you and your microphone for voice commands. " +
        "Images and audio are processed in real time and are never saved or stored by default. " +
        currentLang.safetyReminder
    );
  };

  const navItems: Array<{ id: AppScreen; label: string; icon: typeof Home }> = [
    { id: "home", label: "Home", icon: Home },
    { id: "camera", label: "Camera", icon: Camera },
    { id: "settings", label: "Settings", icon: SettingsIcon },
    { id: "help", label: "Help", icon: HelpCircle },
  ];

  return (
    <div
      {...gestureProps}
      className={`gesture-surface min-h-screen flex flex-col ${
        isHC ? "bg-black text-white" : "bg-zinc-950 text-zinc-50"
      }`}
    >
      {/* Clean 3-Zone Top Bar (Desktop & Mobile) */}
      <header
        data-no-gesture="true"
        className={`border-b px-4 sm:px-6 h-14 flex items-center justify-between gap-8 ${
          isHC ? "bg-black border-yellow-400" : "bg-zinc-950 border-zinc-800"
        }`}
      >
        <button
          type="button"
          onClick={() => setScreen("home")}
          className={`text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0 ${
            isHC ? "text-yellow-400" : "text-white"
          }`}
        >
          AI Vision
        </button>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
          {navItems.map((item) => {
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setScreen(item.id)}
                aria-current={active ? "page" : undefined}
                className={`min-h-[44px] px-2 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  active
                    ? isHC
                      ? "text-yellow-400 border-yellow-400"
                      : "text-amber-400 border-amber-400"
                    : isHC
                    ? "text-white border-transparent hover:text-yellow-300"
                    : "text-zinc-400 border-transparent hover:text-zinc-100"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton theme={settings.theme} compact />
          {!isOnline && (
            <span
              role="status"
              className="text-xs font-bold text-amber-300 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <WifiOff className="w-4 h-4" aria-hidden="true" />
              <span>Offline</span>
            </span>
          )}
        </div>
      </header>

      {/* Visual Ring Indicator when Long-Press is Recognized */}
      {longPressActive && (
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-3 z-40 rounded-3xl border-4 ${
            isHC ? "border-yellow-400" : "border-amber-400"
          }`}
        />
      )}

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-6">
        {/* Top Gemini API Key Connection Bar (Saved in localStorage) */}
        <section
          aria-label="Gemini API key connection"
          data-no-gesture="true"
          className={`rounded-2xl p-3 sm:p-4 border flex flex-col sm:flex-row sm:items-center gap-3 ${
            isHC
              ? "bg-black border-2 border-yellow-400 text-white"
              : "bg-zinc-900 border-zinc-800 text-zinc-100"
          }`}
        >
          <label
            htmlFor="gemini-api-key-input"
            className="flex items-center gap-2 text-sm font-bold whitespace-nowrap shrink-0"
          >
            <KeyRound
              className={`w-5 h-5 shrink-0 ${isHC ? "text-yellow-400" : "text-amber-400"}`}
              aria-hidden="true"
            />
            <span>Gemini API Key</span>
          </label>

          <div className="flex-1 flex items-center gap-2 min-w-0">
            <input
              ref={apiKeyInputRef}
              id="gemini-api-key-input"
              type={showApiKey ? "text" : "password"}
              value={apiKey}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => {
                const saved = saveStoredApiKey(e.target.value);
                setApiKey(saved);
              }}
              placeholder="Paste your Gemini API key to connect"
              className={`flex-1 min-w-0 min-h-[48px] px-3.5 py-2 rounded-xl text-sm sm:text-base font-mono border ${
                isHC
                  ? "bg-black text-yellow-300 border-yellow-400 placeholder:text-yellow-200/60"
                  : "bg-zinc-950 text-zinc-100 border-zinc-700 placeholder:text-zinc-500"
              }`}
            />

            <button
              type="button"
              onClick={() => setShowApiKey((v) => !v)}
              aria-label={showApiKey ? "Hide API key" : "Show API key"}
              className={`min-h-[48px] min-w-[48px] px-3 rounded-xl border flex items-center justify-center shrink-0 ${
                isHC
                  ? "bg-black text-yellow-400 border-yellow-400"
                  : "bg-zinc-950 text-zinc-300 border-zinc-700 hover:bg-zinc-800"
              }`}
            >
              {showApiKey ? (
                <EyeOff className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Eye className="w-5 h-5" aria-hidden="true" />
              )}
            </button>

            {apiKey && (
              <button
                type="button"
                onClick={() => {
                  clearStoredApiKey();
                  setApiKey("");
                  if (geminiLiveActive) {
                    stopGeminiLiveSession();
                  }
                  speak("API key cleared.");
                }}
                className={`min-h-[48px] px-4 rounded-xl text-sm font-bold border whitespace-nowrap shrink-0 ${
                  isHC
                    ? "bg-black text-yellow-400 border-yellow-400"
                    : "bg-zinc-950 text-zinc-200 border-zinc-700 hover:bg-zinc-800"
                }`}
              >
                Clear
              </button>
            )}
          </div>

          <span
            className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
              apiKey
                ? isHC
                  ? "text-yellow-400"
                  : "text-emerald-400"
                : isHC
                ? "text-yellow-200"
                : "text-zinc-400"
            }`}
          >
            {apiKey ? "Saved in browser" : "Key required"}
          </span>
        </section>

        {!settings.privacyAccepted && screen === "home" && (
          <PrivacyOnboarding
            theme={settings.theme}
            onAcceptAndStart={handleAcceptPrivacyAndStart}
            onReadAloud={handleReadPrivacyAloud}
          />
        )}

        {screen === "home" && (
          <HomeScreen
            settings={settings}
            activeMode={mode}
            cameraActive={cameraActive}
            isListening={isListening}
            isSpeaking={isSpeaking}
            interimTranscript={interimTranscript}
            lastResult={lastResult}
            statusMessage={statusMessage}
            onStartDescribe={handleStartDescribe}
            onStartRead={handleStartRead}
            onStartAsk={handleStartAsk}
            onStartGeminiLiveCamera={() => void startGeminiLiveSession()}
            onOpenCamera={() => {
              setScreen("camera");
              void startCamera();
            }}
            onTalkPressStart={startVoiceListening}
            onTalkPressEnd={stopVoiceListening}
            onRepeatLast={handleRepeatLast}
            onStopSpeaking={handleStopSpeaking}
            onTriggerEmergency={handleTriggerEmergency}
          />
        )}

        {screen === "camera" && (
          <LiveCameraScreen
            videoRef={videoRef}
            settings={settings}
            mode={mode}
            cameraActive={cameraActive}
            cameraFacing={cameraFacing}
            cameraError={cameraError}
            hasTorch={hasTorch}
            torchOn={torchOn}
            isAnalyzing={isAnalyzing}
            autoScanEnabled={autoScanEnabled}
            geminiLiveActive={geminiLiveActive}
            geminiLiveConnecting={geminiLiveConnecting}
            liveAiTranscript={liveAiTranscript}
            liveUserTranscript={liveUserTranscript}
            isListening={isListening}
            isSpeaking={isSpeaking}
            interimTranscript={interimTranscript}
            lastResult={lastResult}
            onStopCameraAndReturn={() => {
              stopCamera();
              handleStopSpeaking();
              speak("Camera stopped.");
              setScreen("home");
            }}
            onRestartCamera={() => void startCamera()}
            onFlipCamera={() => {
              const next: CameraFacing = cameraFacing === "environment" ? "user" : "environment";
              void startCamera(next).then((ok) => {
                if (ok) speak(next === "environment" ? "Rear camera active." : "Front camera active.");
              });
            }}
            onUploadPhoto={(file) => void handleUploadPhoto(file)}
            onCaptureNow={(overrideMode, q) => void captureAndAnalyze(overrideMode, q)}
            onToggleAutoScan={() => {
              const next = !autoScanEnabled;
              setAutoScanEnabled(next);
              speak(next ? "Auto-scan resumed." : "Auto-scan paused.");
            }}
            onToggleGeminiLive={() => {
              if (geminiLiveActive) {
                stopGeminiLiveSession();
              } else {
                void startGeminiLiveSession();
              }
            }}
            onSendLiveText={(txt) => liveSessionRef.current.sendTextPrompt(txt)}
            onToggleTorch={() => void handleToggleTorch()}
            onSwitchMode={(nextMode) => setMode(nextMode)}
            onTalkPressStart={startVoiceListening}
            onTalkPressEnd={stopVoiceListening}
            onRepeatLast={handleRepeatLast}
            onStopSpeaking={handleStopSpeaking}
          />
        )}

        {screen === "settings" && (
          <SettingsScreen
            settings={settings}
            voices={voices}
            onUpdateSettings={updateSettings}
            onTestVoice={() =>
              speak(
                `Hello. This is AI Vision speaking in ${currentLang.name}. Hold anywhere for ${settings.longPressMs} milliseconds to talk.`
              )
            }
          />
        )}

        {screen === "help" && (
          <HelpScreen
            settings={settings}
            isTutorialPlaying={isTutorialPlaying}
            onPlayTutorial={handlePlayTutorial}
            onStopTutorial={handleStopSpeaking}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Thumb-Zone Navigation (<= 15% viewport height) */}
      <nav
        aria-label="Mobile bottom navigation"
        data-no-gesture="true"
        className={`md:hidden fixed bottom-0 left-0 right-0 z-30 border-t h-16 grid grid-cols-4 items-center ${
          isHC
            ? "bg-black border-t-2 border-yellow-400"
            : "bg-zinc-950/95 backdrop-blur-md border-zinc-800"
        }`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = screen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setScreen(item.id)}
              aria-current={active ? "page" : undefined}
              className={`h-full flex flex-col items-center justify-center gap-1 text-xs font-bold whitespace-nowrap ${
                active
                  ? isHC
                    ? "text-yellow-400"
                    : "text-amber-400"
                  : isHC
                  ? "text-white"
                  : "text-zinc-400"
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
