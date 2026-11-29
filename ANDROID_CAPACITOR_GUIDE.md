# AI Vision — Setup & Android APK Guide

## 1. Web App Setup & API Key Safety

AI Vision keeps your `GEMINI_API_KEY` strictly on the Node/Express backend (`server.ts`). Camera frames are compressed on-device (`768px` max width, JPEG quality `0.65`) and sent to `POST /api/vision/analyze`. Images and audio are processed in memory and never stored.

### Running Locally
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure `GEMINI_API_KEY` in your environment secrets (or local `.env`, never committed to git).
3. Start the full-stack development server on port `3000`:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```

---

## 2. Turning AI Vision into a Native Android APK (Capacitor)

Because web browsers cannot intercept hardware Volume, Power, or Lock-Screen buttons, AI Vision isolates all shared logic in `src/core/*` and hardware button listeners in `src/plugins/nativeButtonBridge.ts`.

### Step A: Initialize Capacitor
```bash
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "AI Vision" "com.aivision.assistive" --web-dir=dist
npx cap add android
```

### Step B: Required Android Permissions (`android/app/src/main/AndroidManifest.xml`)
Add these permissions inside `<manifest>`:
```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.VIBRATE" />
<uses-permission android:name="android.permission.WAKE_LOCK" />

<uses-feature android:name="android.hardware.camera" android:required="false" />
```

### Step C: Point Capacitor WebView to Your Hosted Backend
Because `/api/vision/analyze` runs on your secure backend (so the Gemini API key is never inside the APK), configure `capacitor.config.ts` to proxy API calls or load your deployed HTTPS URL, and grant WebView camera/mic permissions in `MainActivity.kt`:
```kotlin
override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
}
```

### Step D: Volume Button Long-Press & Double-Press (`MainActivity.kt`)
Override `dispatchKeyEvent` in `MainActivity.kt` to detect Volume Up/Down presses and forward them directly into `src/plugins/nativeButtonBridge.ts`:
```kotlin
private var volumeDownTime = 0L
private var lastVolumeTapTime = 0L
private val handler = android.os.Handler(android.os.Looper.getMainLooper())
private var longPressRunnable: Runnable? = null

override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean {
    if (event.keyCode == android.view.KeyEvent.KEYCODE_VOLUME_UP ||
        event.keyCode == android.view.KeyEvent.KEYCODE_VOLUME_DOWN) {
        if (event.action == android.view.KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
            volumeDownTime = System.currentTimeMillis()
            longPressRunnable = Runnable {
                bridge?.webView?.post {
                    bridge?.webView?.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('aivision:native-button',{detail:{action:'volumeLongPress'}}))",
                        null
                    )
                }
            }
            handler.postDelayed(longPressRunnable!!, 600L)
            return true
        }
        if (event.action == android.view.KeyEvent.ACTION_UP) {
            longPressRunnable?.let { handler.removeCallbacks(it) }
            val held = System.currentTimeMillis() - volumeDownTime
            if (held < 600L) {
                val now = System.currentTimeMillis()
                if (now - lastVolumeTapTime <= 350L) {
                    lastVolumeTapTime = 0L
                    bridge?.webView?.post {
                        bridge?.webView?.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('aivision:native-button',{detail:{action:'volumeDoublePress'}}))",
                            null
                        )
                    }
                } else {
                    lastVolumeTapTime = now
                }
            }
            return true
        }
    }
    return super.dispatchKeyEvent(event)
}
```

### Step E: Lock-Screen Launch & App Shortcuts
1. Add Android App Shortcuts in `res/xml/shortcuts.xml` pointing to `/?action=describe` and `/?action=read`.
2. Users can say **"Hey Google, open AI Vision"** or pin the AI Vision home screen widget / shortcut for 1-tap launch.

### Step F: Build the APK
```bash
npx cap sync android
cd android && ./gradlew assembleDebug
```
The output APK is generated at `android/app/build/outputs/apk/debug/app-debug.apk`.
