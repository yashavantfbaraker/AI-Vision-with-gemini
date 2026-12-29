import { GoogleGenAI, Modality, type LiveServerMessage, type Session } from "@google/genai";
import { captureCompressedFrame } from "./cameraEngine";
import { buildVisionSystemInstruction, getStoredApiKey } from "./visionClient";

export interface GeminiLiveCallbacks {
  onReady: () => void;
  onInputTranscript: (text: string) => void;
  onOutputTranscript: (text: string) => void;
  onError: (message: string) => void;
  onClose: () => void;
}

function downsampleFloat32(input: Float32Array, inputRate: number, targetRate: number): Float32Array {
  if (inputRate <= targetRate || inputRate <= 0) {
    return input;
  }
  const ratio = inputRate / targetRate;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(outputLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.min(input.length, Math.round((offsetResult + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i++) {
      sum += input[i] ?? 0;
      count++;
    }
    result[offsetResult] = count > 0 ? sum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const pcm16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i] ?? 0));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm24kToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = (int16[i] ?? 0) / 32768;
  }
  return float32;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  let raw = fallback;
  if (err instanceof Error && err.message) {
    raw = err.message;
  } else if (typeof err === "object" && err !== null) {
    const record = err as { message?: unknown; error?: { message?: unknown } };
    if (typeof record.error?.message === "string" && record.error.message) {
      raw = record.error.message;
    } else if (typeof record.message === "string" && record.message) {
      raw = record.message;
    }
  }
  const upper = raw.toUpperCase();
  if (upper.includes("API_KEY_INVALID") || upper.includes("PERMISSION_DENIED")) {
    return "Your Gemini API key could not be verified. Please double-check the key in the top box.";
  }
  if (upper.includes("RESOURCE_EXHAUSTED") || upper.includes("429")) {
    return "Gemini rate limit or quota reached. Please wait a moment and try again.";
  }
  return raw;
}

export class GeminiLiveCameraSession {
  private session: Session | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private videoTimerId: number | null = null;
  private nextPlayTime = 0;
  private activeSources: Set<AudioBufferSourceNode> = new Set();
  private closed = false;

  async start(
    getVideoElement: () => HTMLVideoElement | null,
    languageName: string,
    callbacks: GeminiLiveCallbacks,
    explicitApiKey?: string
  ): Promise<void> {
    this.stop();
    this.closed = false;

    const apiKey = (explicitApiKey ?? getStoredApiKey()).trim();
    if (!apiKey) {
      callbacks.onError("Please paste your Gemini API key in the box at the top of the screen first.");
      return;
    }

    try {
      this.outputCtx = new AudioContext({ sampleRate: 24000 });
    } catch {
      this.outputCtx = new AudioContext();
    }
    this.nextPlayTime = 0;
    if (this.outputCtx.state === "suspended") {
      void this.outputCtx.resume().catch(() => undefined);
    }

    // Live API (BidiGenerateContent) requires v1beta (@google/genai >= 3.0.0 defaults to v1).
    const ai = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });

    try {
      const session = await ai.live.connect({
        model: "gemini-4-live",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: buildVisionSystemInstruction(languageName),
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (this.closed) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              callbacks.onInputTranscript(content.inputTranscription.text);
            }
            if (content?.outputTranscription?.text) {
              callbacks.onOutputTranscript(content.outputTranscription.text);
            }
            if (content?.interrupted) {
              this.clearPlaybackQueue();
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                this.scheduleAudioPlayback(part.inlineData.data);
              }
            }
          },
          onerror: (err: unknown) => {
            if (!this.closed) {
              callbacks.onError(extractErrorMessage(err, "Lost connection to Gemini Live Camera."));
            }
          },
          onclose: () => {
            if (!this.closed) {
              this.stop();
              callbacks.onClose();
            }
          },
        },
      });

      if (this.closed) {
        try {
          session.close();
        } catch {
          // Ignore close errors
        }
        return;
      }

      this.session = session;
      callbacks.onReady();

      const sendVideoFrame = (): boolean => {
        if (this.closed || !this.session) return false;
        const videoEl = getVideoElement();
        if (!videoEl) return false;
        const frame = captureCompressedFrame(videoEl, 640, 0.55);
        if (!frame) return false;
        this.session.sendRealtimeInput({
          video: { data: frame.base64, mimeType: frame.mimeType },
        });
        return true;
      };

      sendVideoFrame();
      this.videoTimerId = window.setInterval(() => {
        sendVideoFrame();
      }, 1000);

      try {
        session.sendClientContent({
          turns: [
            {
              role: "user",
              parts: [
                {
                  text: "Briefly greet me in one short sentence and tell me what is directly in front of the camera right now.",
                },
              ],
            },
          ],
          turnComplete: true,
        });
      } catch {
        // Ignore initial prompt send error if session closes immediately
      }

      try {
        if (navigator.mediaDevices?.getUserMedia) {
          this.micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              channelCount: 1,
              sampleRate: 16000,
              echoCancellation: true,
              noiseSuppression: true,
            },
            video: false,
          });
          if (this.closed) {
            this.micStream.getTracks().forEach((t) => t.stop());
            this.micStream = null;
            return;
          }

          try {
            this.inputCtx = new AudioContext({ sampleRate: 16000 });
          } catch {
            this.inputCtx = new AudioContext();
          }
          if (this.inputCtx.state === "suspended") {
            void this.inputCtx.resume().catch(() => undefined);
          }

          const nativeSampleRate = this.inputCtx.sampleRate || 16000;
          const source = this.inputCtx.createMediaStreamSource(this.micStream);
          const processor = this.inputCtx.createScriptProcessor(4096, 1, 1);
          this.processor = processor;
          source.connect(processor);
          processor.connect(this.inputCtx.destination);

          processor.onaudioprocess = (event) => {
            if (this.closed || !this.session) return;
            const rawChannel = event.inputBuffer.getChannelData(0);
            const pcmChannel =
              nativeSampleRate === 16000
                ? rawChannel
                : downsampleFloat32(rawChannel, nativeSampleRate, 16000);
            const audioBase64 = float32ToPcm16Base64(pcmChannel);
            this.session.sendRealtimeInput({
              audio: { data: audioBase64, mimeType: "audio/pcm;rate=16000" },
            });
          };
        }
      } catch {
        // Microphone unavailable: live video + typed prompts still work
      }
    } catch (err: unknown) {
      if (!this.closed) {
        this.stop();
        callbacks.onError(
          extractErrorMessage(
            err,
            "Could not connect to Gemini Live Camera. Check your Gemini API key and internet connection."
          )
        );
      }
    }
  }

  sendTextPrompt(text: string): void {
    if (this.session && !this.closed && text.trim()) {
      this.session.sendClientContent({
        turns: [{ role: "user", parts: [{ text: text.trim() }] }],
        turnComplete: true,
      });
    }
  }

  private scheduleAudioPlayback(base64Pcm: string): void {
    if (!this.outputCtx) return;
    if (this.outputCtx.state === "suspended") {
      void this.outputCtx.resume().catch(() => undefined);
    }
    const float32 = base64Pcm24kToFloat32(base64Pcm);
    const buffer = this.outputCtx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const source = this.outputCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.outputCtx.destination);

    const now = this.outputCtx.currentTime;
    if (this.nextPlayTime < now) {
      this.nextPlayTime = now;
    }
    source.start(this.nextPlayTime);
    this.nextPlayTime += buffer.duration;

    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
    };
  }

  private clearPlaybackQueue(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped sources
      }
    }
    this.activeSources.clear();
    if (this.outputCtx) {
      this.nextPlayTime = this.outputCtx.currentTime;
    }
  }

  stop(): void {
    this.closed = true;
    if (this.videoTimerId !== null) {
      window.clearInterval(this.videoTimerId);
      this.videoTimerId = null;
    }
    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
      this.processor = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.inputCtx) {
      this.inputCtx.close().catch(() => undefined);
      this.inputCtx = null;
    }
    this.clearPlaybackQueue();
    if (this.outputCtx) {
      this.outputCtx.close().catch(() => undefined);
      this.outputCtx = null;
    }
    if (this.session) {
      try {
        this.session.close();
      } catch {
        // Ignore session close errors
      }
      this.session = null;
    }
  }
}
