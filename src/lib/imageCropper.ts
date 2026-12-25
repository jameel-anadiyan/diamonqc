import {
  computeStoneFingerprint,
  type StoneFingerprint,
} from "./stoneFingerprint";

export interface CroppedStoneImage {
  dataUrl: string;
  base64: string;
  /** 3x magnified 320x320 center culet close-up for high-precision culet inspection */
  culetZoomBase64: string;
  /** Perceptual optical fingerprint for same-stone slide stability locking */
  fingerprint: StoneFingerprint;
  blob: Blob;
  width: number;
  height: number;
  sizeBytes: number;
}

const TARGET_SIZE = 640;
const CULET_ZOOM_SIZE = 320;
const CULET_CROP_RATIO = 0.38;
const JPEG_QUALITY = 0.85;

function createCuletZoomBase64(fullCanvas: HTMLCanvasElement): string {
  const cropSide = Math.round(fullCanvas.width * CULET_CROP_RATIO);
  const sx = Math.round((fullCanvas.width - cropSide) / 2);
  const sy = Math.round((fullCanvas.height - cropSide) / 2);

  const zoomCanvas = document.createElement("canvas");
  zoomCanvas.width = CULET_ZOOM_SIZE;
  zoomCanvas.height = CULET_ZOOM_SIZE;
  const ctx = zoomCanvas.getContext("2d");
  if (!ctx) return "";

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    fullCanvas,
    sx,
    sy,
    cropSide,
    cropSide,
    0,
    0,
    CULET_ZOOM_SIZE,
    CULET_ZOOM_SIZE
  );

  const dataUrl = zoomCanvas.toDataURL("image/jpeg", 0.92);
  return dataUrl.split(",")[1] ?? "";
}

function canvasToCroppedResult(
  canvas: HTMLCanvasElement
): Promise<CroppedStoneImage> {
  return new Promise((resolve, reject) => {
    const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
    const base64 = dataUrl.split(",")[1] ?? "";
    const culetZoomBase64 = createCuletZoomBase64(canvas);
    const fingerprint = computeStoneFingerprint(canvas);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Failed to encode 640x640 JPEG blob"));
          return;
        }
        resolve({
          dataUrl,
          base64,
          culetZoomBase64,
          fingerprint,
          blob,
          width: TARGET_SIZE,
          height: TARGET_SIZE,
          sizeBytes: blob.size,
        });
      },
      "image/jpeg",
      JPEG_QUALITY
    );
  });
}

function drawCenteredSquare(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  zoom = 1,
  aspectScaleX = 1
): HTMLCanvasElement {
  const clampedZoom = Math.max(1, Math.min(3, zoom));
  const clampedAspect = Math.max(0.5, Math.min(2, aspectScaleX));

  // Effective displayed dimensions after horizontal aspect-ratio correction
  const effectiveW = srcWidth * clampedAspect;
  const effectiveH = srcHeight;
  const minEffectiveSide = Math.min(effectiveW, effectiveH);
  const cropEffectiveSide = minEffectiveSide / clampedZoom;

  // Map the square crop back into source pixel coordinates
  const cropSrcW = cropEffectiveSide / clampedAspect;
  const cropSrcH = cropEffectiveSide;
  const sx = (srcWidth - cropSrcW) / 2;
  const sy = (srcHeight - cropSrcH) / 2;

  const canvas = document.createElement("canvas");
  canvas.width = TARGET_SIZE;
  canvas.height = TARGET_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to initialize 2D canvas context");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#020617";
  ctx.fillRect(0, 0, TARGET_SIZE, TARGET_SIZE);
  ctx.drawImage(source, sx, sy, cropSrcW, cropSrcH, 0, 0, TARGET_SIZE, TARGET_SIZE);

  return canvas;
}

export async function cropVideoFrameToJpeg(
  video: HTMLVideoElement,
  zoom = 1,
  aspectScaleX = 1
): Promise<CroppedStoneImage> {
  if (!video.videoWidth || !video.videoHeight) {
    throw new Error("Camera stream is not ready yet");
  }
  const canvas = drawCenteredSquare(
    video,
    video.videoWidth,
    video.videoHeight,
    zoom,
    aspectScaleX
  );
  return canvasToCroppedResult(canvas);
}

export async function cropImageElementToJpeg(
  img: HTMLImageElement,
  zoom = 1
): Promise<CroppedStoneImage> {
  if (!img.naturalWidth || !img.naturalHeight) {
    throw new Error("Uploaded image has not finished loading");
  }
  const canvas = drawCenteredSquare(
    img,
    img.naturalWidth,
    img.naturalHeight,
    zoom
  );
  return canvasToCroppedResult(canvas);
}

function isHeicFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return (
    file.type === "image/heic" ||
    file.type === "image/heif" ||
    lower.endsWith(".heic") ||
    lower.endsWith(".heif")
  );
}

function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Browser could not decode this image"));
    img.src = url;
  });
}

/**
 * Converts a user-selected image file (JPG, PNG, WebP, HEIC) into a displayable
 * object URL plus a loaded HTMLImageElement for instant cropping.
 */
export async function prepareUploadedImage(file: File): Promise<{
  previewUrl: string;
  image: HTMLImageElement;
}> {
  let workingBlob: Blob = file;

  // Try native decode first (Safari decodes HEIC natively); fall back to heic2any
  const initialUrl = URL.createObjectURL(workingBlob);
  try {
    const image = await loadImageFromUrl(initialUrl);
    return { previewUrl: initialUrl, image };
  } catch {
    URL.revokeObjectURL(initialUrl);
    if (!isHeicFile(file)) {
      throw new Error(
        `Unsupported or corrupted image file (${file.name}). Please upload JPG, PNG, WebP, or HEIC.`
      );
    }
  }

  // HEIC conversion fallback via heic2any
  const { default: heic2any } = await import("heic2any");
  const converted = await heic2any({
    blob: file,
    toType: "image/jpeg",
    quality: 0.92,
  });
  workingBlob = Array.isArray(converted) ? converted[0] : converted;
  const convertedUrl = URL.createObjectURL(workingBlob);
  try {
    const image = await loadImageFromUrl(convertedUrl);
    return { previewUrl: convertedUrl, image };
  } catch {
    URL.revokeObjectURL(convertedUrl);
    throw new Error("Could not decode HEIC image after conversion.");
  }
}

export async function cropFileToJpeg(
  file: File,
  zoom = 1
): Promise<CroppedStoneImage> {
  const { previewUrl, image } = await prepareUploadedImage(file);
  try {
    return await cropImageElementToJpeg(image, zoom);
  } finally {
    URL.revokeObjectURL(previewUrl);
  }
}
