/**
 * Client-side image compression helper for Mind Map nodes.
 * Resizes images to <= 720px wide and encodes as compact WebP/JPEG data URLs
 * so they store safely inside Firestore documents (< 1 MB total limit) and
 * never hit CORS issues during Ultra-HD PNG/PDF export.
 */

export const MAX_IMAGE_WIDTH = 720;
export const TARGET_IMAGE_BYTES = 140 * 1024; // ~140 KB soft target per image
export const FIRESTORE_DOC_WARN_BYTES = 750 * 1024; // Warn at ~750 KB
export const FIRESTORE_DOC_MAX_BYTES = 950 * 1024; // Hard safety margin under 1 MB

const ACCEPTED_MIME_PREFIXES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];

export function isSupportedImageFile(file: File | Blob): boolean {
  const mime = (file.type || '').toLowerCase();
  if (ACCEPTED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix))) {
    return true;
  }
  if (file instanceof File) {
    return /\.(png|jpe?g|webp|gif)$/i.test(file.name);
  }
  return false;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  if (!dataUrl) return 0;
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.ceil((base64.length * 3) / 4);
}

export function estimateMindMapPayloadBytes(nodes: unknown, edges: unknown): number {
  try {
    return new Blob([JSON.stringify({ nodes, edges })]).size;
  } catch {
    return 0;
  }
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพนี้ได้ กรุณาลองไฟล์อื่น'));
    img.src = src;
  });
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('ไม่สามารถแปลงไฟล์รูปภาพเป็น Data URL ได้'));
      }
    };
    reader.onerror = () => reject(new Error('อ่านไฟล์รูปภาพไม่สำเร็จ'));
    reader.readAsDataURL(blob);
  });
}

export interface CompressedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export async function compressImageToDataUrl(
  file: File | Blob,
  maxWidth = MAX_IMAGE_WIDTH
): Promise<CompressedImageResult> {
  if (!isSupportedImageFile(file)) {
    throw new Error('รองรับเฉพาะไฟล์รูปภาพ PNG, JPG, WEBP และ GIF เท่านั้น');
  }

  const rawDataUrl = await readBlobAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const naturalW = img.naturalWidth || img.width || 480;
  const naturalH = img.naturalHeight || img.height || 320;
  const baseScale = naturalW > maxWidth ? maxWidth / naturalW : 1;

  let width = Math.max(120, Math.round(naturalW * baseScale));
  let height = Math.max(80, Math.round(naturalH * baseScale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('เบราว์เซอร์ไม่รองรับการย่อขนาดรูปภาพ (Canvas 2D)');
  }

  const encode = (mime: string, quality: number): string => {
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL(mime, quality);
  };

  // Try WebP first (best compression for Mind Map screenshots & graphics), fallback to JPEG
  let resultUrl = encode('image/webp', 0.8);
  if (!resultUrl.startsWith('data:image/webp')) {
    resultUrl = encode('image/jpeg', 0.8);
  }

  let sizeBytes = estimateDataUrlBytes(resultUrl);
  const activeMime = resultUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';

  // Step down quality & dimensions if still above target size
  const qualities = [0.68, 0.56, 0.45];
  for (const q of qualities) {
    if (sizeBytes <= TARGET_IMAGE_BYTES) break;
    resultUrl = encode(activeMime, q);
    sizeBytes = estimateDataUrlBytes(resultUrl);
  }

  if (sizeBytes > TARGET_IMAGE_BYTES && width > 420) {
    const shrink = 420 / width;
    width = Math.round(width * shrink);
    height = Math.round(height * shrink);
    resultUrl = encode(activeMime, 0.6);
    sizeBytes = estimateDataUrlBytes(resultUrl);
  }

  return {
    dataUrl: resultUrl,
    width,
    height,
    sizeBytes,
  };
}
