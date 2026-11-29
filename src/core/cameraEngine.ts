export type CameraFacing = "environment" | "user";

export interface CameraStartResult {
  stream: MediaStream;
  hasTorch: boolean;
  facing: CameraFacing;
}

export async function startCameraStream(facing: CameraFacing = "environment"): Promise<CameraStartResult> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error("Camera access is not supported in this browser.");
  }

  let stream: MediaStream;
  let resolvedFacing = facing;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facing },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });
  } catch {
    // Fallback to any available camera (e.g., laptop webcam)
    stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: false,
    });
    resolvedFacing = "user";
  }

  const track = stream.getVideoTracks()[0];
  let hasTorch = false;
  if (track && typeof track.getCapabilities === "function") {
    const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
    hasTorch = Boolean(caps.torch);
  }

  return { stream, hasTorch, facing: resolvedFacing };
}

export async function startRearCamera(): Promise<CameraStartResult> {
  return startCameraStream("environment");
}

export async function setCameraTorch(stream: MediaStream | null, enabled: boolean): Promise<boolean> {
  if (!stream) return false;
  const track = stream.getVideoTracks()[0];
  if (!track) return false;
  try {
    await track.applyConstraints({
      advanced: [{ torch: enabled } as MediaTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

export function stopCameraStream(stream: MediaStream | null): void {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    track.stop();
  });
}

/**
 * Captures a compressed JPEG frame optimized for low latency and minimal mobile data usage.
 * Max width 768px at 0.65 JPEG quality typically produces 25KB-55KB frames.
 */
export function captureCompressedFrame(
  video: HTMLVideoElement,
  maxWidth = 768,
  quality = 0.65
): { base64: string; mimeType: "image/jpeg" } | null {
  if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }

  const scale = Math.min(1, maxWidth / video.videoWidth);
  const targetWidth = Math.round(video.videoWidth * scale);
  const targetHeight = Math.round(video.videoHeight * scale);

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
  const dataUrl = canvas.toDataURL("image/jpeg", quality);
  const base64 = dataUrl.split(",")[1] ?? "";
  if (!base64) return null;

  return { base64, mimeType: "image/jpeg" };
}

/**
 * Compresses an uploaded/captured image File into a JPEG frame for Gemini Vision analysis.
 */
export async function compressImageFile(
  file: File,
  maxWidth = 900,
  quality = 0.72
): Promise<{ base64: string; mimeType: "image/jpeg" }> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read the selected image."));
      el.src = bitmapUrl;
    });

    const scale = Math.min(1, maxWidth / img.width);
    const targetWidth = Math.max(1, Math.round(img.width * scale));
    const targetHeight = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    const base64 = dataUrl.split(",")[1] ?? "";
    if (!base64) throw new Error("Failed to encode image.");
    return { base64, mimeType: "image/jpeg" };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
