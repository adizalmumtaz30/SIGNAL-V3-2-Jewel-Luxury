export type ImageAssetKind = 'portrait' | 'logo' | 'signature' | 'background';

export interface WebpOptimizeResult {
  dataUrl: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  byteSize: number;
  isLowResolution: boolean;
  mimeType: 'image/webp' | 'image/jpeg' | 'image/png';
}

export interface WebpOptimizeOptions {
  kind?: ImageAssetKind;
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  aspectCrop?: boolean;
  focalPosX?: number;
  focalPosY?: number;
  transparentBackground?: boolean;
}

const PRESET_DIMENSIONS: Record<
  ImageAssetKind,
  { maxWidth: number; maxHeight: number; aspectCrop: boolean; transparent: boolean }
> = {
  portrait: { maxWidth: 450, maxHeight: 600, aspectCrop: true, transparent: false },
  logo: { maxWidth: 512, maxHeight: 512, aspectCrop: false, transparent: true },
  signature: { maxWidth: 640, maxHeight: 360, aspectCrop: false, transparent: true },
  background: { maxWidth: 1011, maxHeight: 1011, aspectCrop: false, transparent: false },
};

export function estimateDataUrlByteSize(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64 = dataUrl.slice(commaIdx + 1);
  return Math.floor((base64.length * 3) / 4);
}

export async function inspectImageDimensions(
  src: string
): Promise<{ width: number; height: number } | null> {
  if (!src || typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || img.width, height: img.naturalHeight || img.height });
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Optimizes user uploaded photos, institution logos, signatures, stamps, and custom backgrounds
 * using HTML5 Canvas to WebP (quality 0.85 by default) sized appropriately for 300 DPI CR80 printing
 * without inflating Neon PostgreSQL payload size.
 */
export async function optimizeImageToWebp(
  file: File,
  options?: WebpOptimizeOptions
): Promise<WebpOptimizeResult> {
  const kind = options?.kind ?? 'portrait';
  const preset = PRESET_DIMENSIONS[kind];
  const targetMaxW = options?.maxWidth ?? preset.maxWidth;
  const targetMaxH = options?.maxHeight ?? preset.maxHeight;
  const quality = options?.quality ?? 0.85;
  const aspectCrop = options?.aspectCrop ?? preset.aspectCrop;
  const transparent = options?.transparentBackground ?? preset.transparent;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Gagal membaca berkas gambar "${file.name}".`));
      el.src = objectUrl;
    });

    const originalWidth = img.naturalWidth || img.width;
    const originalHeight = img.naturalHeight || img.height;
    const isLowResolution =
      kind === 'portrait' || kind === 'background'
        ? Math.min(originalWidth, originalHeight) < 300
        : Math.min(originalWidth, originalHeight) < 120;

    let outW: number;
    let outH: number;
    let sx = 0;
    let sy = 0;
    let sw = originalWidth;
    let sh = originalHeight;

    if (aspectCrop) {
      outW = targetMaxW;
      outH = targetMaxH;
      const srcRatio = originalWidth / Math.max(1, originalHeight);
      const dstRatio = outW / outH;
      if (srcRatio > dstRatio) {
        sw = originalHeight * dstRatio;
        const focusX = (options?.focalPosX ?? 50) / 100;
        sx = Math.max(0, Math.min(originalWidth - sw, (originalWidth - sw) * focusX));
      } else if (srcRatio < dstRatio) {
        sh = originalWidth / dstRatio;
        const focusY = (options?.focalPosY ?? 22) / 100;
        sy = Math.max(0, Math.min(originalHeight - sh, (originalHeight - sh) * focusY));
      }
    } else {
      const ratio = Math.min(1, targetMaxW / Math.max(1, originalWidth), targetMaxH / Math.max(1, originalHeight));
      outW = Math.max(1, Math.round(originalWidth * ratio));
      outH = Math.max(1, Math.round(originalHeight * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas browser tidak tersedia untuk kompresi gambar.');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (!transparent) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, outW, outH);
    } else {
      ctx.clearRect(0, 0, outW, outH);
    }

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

    let dataUrl = canvas.toDataURL('image/webp', quality);
    let mimeType: 'image/webp' | 'image/jpeg' | 'image/png' = 'image/webp';

    // Safari / fallback safety if browser refuses WebP encoding
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = transparent
        ? canvas.toDataURL('image/png')
        : canvas.toDataURL('image/jpeg', 0.85);
      mimeType = transparent ? 'image/png' : 'image/jpeg';
    }

    return {
      dataUrl,
      width: outW,
      height: outH,
      originalWidth,
      originalHeight,
      byteSize: estimateDataUrlByteSize(dataUrl),
      isLowResolution,
      mimeType,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
