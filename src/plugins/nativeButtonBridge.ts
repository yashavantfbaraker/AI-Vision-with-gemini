/**
 * Native Hardware Button & Deep-Link Plugin Bridge (Capacitor / Android Phase)
 *
 * Browsers cannot intercept hardware Volume, Power, or Lock-Screen button presses.
 * This isolated plugin module bridges Capacitor native Android events to AI Vision's
 * shared TypeScript core so the exact same gesture & voice logic works on both web
 * and native Android APK builds.
 *
 * Native Android Wiring:
 * 1. Override `dispatchKeyEvent` in Android `MainActivity.kt` to detect:
 *    - Volume Up / Down Long Press (>= 600ms) -> emit "volumeLongPress"
 *    - Volume Up / Down Double Press (<= 350ms) -> emit "volumeDoublePress"
 * 2. Forward events to WebView via Capacitor Plugin `HardwareButtons` or
 *    `window.dispatchEvent(new CustomEvent('aivision:native-button', { detail: { action } }))`.
 * 3. Android App Shortcuts / Lock-Screen Widget launch with URL query params:
 *    - `/?action=describe`
 *    - `/?action=read`
 *    - `/?action=ask`
 *    - `/?action=emergency`
 */

export type NativeButtonAction =
  | "volumeLongPress"
  | "volumeDoublePress"
  | "shortcutDescribe"
  | "shortcutRead"
  | "shortcutAsk"
  | "shortcutEmergency";

export interface NativeButtonBridgeHandlers {
  onVolumeLongPress: () => void;
  onVolumeDoublePress: () => void;
  onShortcutAction: (action: "describe" | "read" | "ask" | "emergency") => void;
}

interface CapacitorPluginHandle {
  remove: () => Promise<void>;
}

interface CapacitorHardwareButtonsPlugin {
  addListener?: (
    eventName: string,
    listenerFunc: (data: { action?: NativeButtonAction }) => void
  ) => Promise<CapacitorPluginHandle>;
}

export function registerNativeButtonBridge(handlers: NativeButtonBridgeHandlers): () => void {
  const cleanupFns: Array<() => void> = [];

  // 1. Check URL deep-link shortcuts (Android App Shortcuts / Home Screen Shortcuts / Voice Assistant)
  const params = new URLSearchParams(window.location.search);
  const urlAction = params.get("action");
  if (
    urlAction === "describe" ||
    urlAction === "read" ||
    urlAction === "ask" ||
    urlAction === "emergency"
  ) {
    setTimeout(() => handlers.onShortcutAction(urlAction), 250);
  }

  // 2. Listen for Capacitor native plugin events when wrapped as an Android APK
  const win = window as unknown as {
    Capacitor?: {
      Plugins?: {
        HardwareButtons?: CapacitorHardwareButtonsPlugin;
      };
    };
  };

  const plugin = win.Capacitor?.Plugins?.HardwareButtons;
  if (plugin?.addListener) {
    let handlePromise = plugin.addListener("hardwareButtonEvent", (payload) => {
      if (payload.action === "volumeLongPress") handlers.onVolumeLongPress();
      if (payload.action === "volumeDoublePress") handlers.onVolumeDoublePress();
      if (payload.action === "shortcutDescribe") handlers.onShortcutAction("describe");
      if (payload.action === "shortcutRead") handlers.onShortcutAction("read");
      if (payload.action === "shortcutAsk") handlers.onShortcutAction("ask");
      if (payload.action === "shortcutEmergency") handlers.onShortcutAction("emergency");
    });
    cleanupFns.push(() => {
      handlePromise?.then((h) => h.remove()).catch(() => undefined);
    });
  }

  // 3. Listen for CustomEvent dispatched directly by Android WebView evaluateJavascript
  const onNativeCustomEvent = (event: Event) => {
    const custom = event as CustomEvent<{ action?: NativeButtonAction }>;
    const action = custom.detail?.action;
    if (action === "volumeLongPress") handlers.onVolumeLongPress();
    if (action === "volumeDoublePress") handlers.onVolumeDoublePress();
    if (action === "shortcutDescribe") handlers.onShortcutAction("describe");
    if (action === "shortcutRead") handlers.onShortcutAction("read");
    if (action === "shortcutAsk") handlers.onShortcutAction("ask");
    if (action === "shortcutEmergency") handlers.onShortcutAction("emergency");
  };
  window.addEventListener("aivision:native-button", onNativeCustomEvent);
  cleanupFns.push(() => window.removeEventListener("aivision:native-button", onNativeCustomEvent));

  // 4. Desktop/Bluetooth keyboard accessibility simulation for hardware button testing
  let keyDownTime = 0;
  let lastKeyTapTime = 0;
  const onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
      return;
    }
    if ((e.key === "F9" || e.key === "VolumeUp" || e.key === "VolumeDown") && !e.repeat) {
      keyDownTime = Date.now();
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === "F9" || e.key === "VolumeUp" || e.key === "VolumeDown") {
      const heldMs = Date.now() - keyDownTime;
      if (heldMs >= 600) {
        handlers.onVolumeLongPress();
      } else {
        const now = Date.now();
        if (now - lastKeyTapTime <= 350) {
          lastKeyTapTime = 0;
          handlers.onVolumeDoublePress();
        } else {
          lastKeyTapTime = now;
        }
      }
    }
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  cleanupFns.push(() => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
  });

  return () => {
    cleanupFns.forEach((fn) => fn());
  };
}
