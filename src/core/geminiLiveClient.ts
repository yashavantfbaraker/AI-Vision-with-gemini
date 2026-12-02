import { captureCompressedFrame } from "./cameraEngine";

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

export class GeminiLiveCameraSession {
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private videoTimerId: number | null = null;
  private nextPlayTime = 0;
  private activeSources: Set<AudioBufferSourceNode> = new Set();
  private closed = false;
  private readyTriggered = false;

  async start(
    getVideoElement: () => HTMLVideoElement | null,
    languageName: string,
    callbacks: GeminiLiveCallbacks
  ): Promise<void> {
    this.stop();
    this.closed = false;
    this.readyTriggered = false;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/api/live?lang=${encodeURIComponent(languageName)}`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    try {
      this.outputCtx = new AudioContext({ sampleRate: 24000 });
    } catch {
      this.outputCtx = new AudioContext();
    }
    this.nextPlayTime = 0;
    if (this.outputCtx.state === "suspended") {
      void this.outputCtx.resume().catch(() => undefined);
    }

    const sendVideoFrame = (): boolean => {
      if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
      const videoEl = getVideoElement();
      if (!videoEl) return false;
      const frame = captureCompressedFrame(videoEl, 640, 0.55);
      if (!frame) return false;
      this.ws.send(JSON.stringify({ video: frame.base64, mimeType: frame.mimeType }));
      return true;
    };

    const startMediaPipelines = async () => {
      if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;

      sendVideoFrame();
      if (this.videoTimerId === null) {
        this.videoTimerId = window.setInterval(() => {
          sendVideoFrame();
        }, 1000);
      }

      try {
        this.ws.send(
          JSON.stringify({
            text: "Briefly greet me in one short sentence and tell me what is directly in front of the camera right now.",
          })
        );
      } catch {
        // Ignore send errors if socket closes immediately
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
            if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
            const rawChannel = event.inputBuffer.getChannelData(0);
            const pcmChannel =
              nativeSampleRate === 16000
                ? rawChannel
                : downsampleFloat32(rawChannel, nativeSampleRate, 16000);
            const audioBase64 = float32ToPcm16Base64(pcmChannel);
            this.ws.send(JSON.stringify({ audio: audioBase64 }));
          };
        }
      } catch {
        // Microphone unavailable: live video + typed prompts still work
      }
    };

    ws.onmessage = (event) => {
      if (this.closed) return;
      try {
        const msg = JSON.parse(String(event.data)) as {
          ready?: boolean;
          audio?: string;
          inputTranscript?: string;
          outputTranscript?: string;
          interrupted?: boolean;
          error?: string;
        };

        if (msg.ready && !this.readyTriggered) {
          this.readyTriggered = true;
          callbacks.onReady();
          void startMediaPipelines();
        }
        if (msg.error) {
          callbacks.onError(msg.error);
        }
        if (msg.inputTranscript) {
          callbacks.onInputTranscript(msg.inputTranscript);
        }
        if (msg.outputTranscript) {
          callbacks.onOutputTranscript(msg.outputTranscript);
        }
        if (msg.interrupted) {
          this.clearPlaybackQueue();
        }
        if (msg.audio) {
          this.scheduleAudioPlayback(msg.audio);
        }
      } catch {
        // Ignore malformed server payload
      }
    };

    ws.onerror = () => {
      if (!this.closed) {
        callbacks.onError("Lost connection to Gemini Live Camera.");
      }
    };

    ws.onclose = () => {
      if (!this.closed) {
        this.stop();
        callbacks.onClose();
      }
    };
  }

  sendTextPrompt(text: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && text.trim()) {
      this.ws.send(JSON.stringify({ text: text.trim() }));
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
    this.readyTriggered = false;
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
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore ws close errors
      }
      this.ws = null;
    }
  }
}
