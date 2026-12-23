// D-77: reads a QR code from a picture, in the browser: nothing of the picture leaves the device. The reader is loaded only
// when somebody scans.
export type ReadQr = (pixels: Uint8ClampedArray, width: number, height: number) => string | null;

export async function loadQrReader(): Promise<ReadQr> {
  const { default: jsQR } = await import('jsqr');
  return (pixels, width, height) => {
    const text = jsQR(pixels, width, height)?.data.trim();
    return text === undefined || text === '' ? null : text;
  };
}

/** One part of a picture, in its own pixels. */
export interface Region {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * What to read, quick first. The label of a device is small: on a photo of a whole camera its code is lost when the picture is
 * made smaller, so the photo is read again closer to its full size.
 */
export const PHOTO_SIDES = [1000, 2200, 4000];
/** A frame of the camera: the whole of it made smaller, then its middle as it is, where a small label is held. */
export const FRAME_SIDE = 1000;
export function middleOf(width: number, height: number): Region {
  const side = Math.min(width, height, 800);
  return { x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), width: side, height: side };
}

/** A part of a camera frame or a photo as pixels, its longest side no longer than `maxSide`. */
export function pixelsOf(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  part: Region,
  maxSide: number,
): ImageData | null {
  const scale = Math.min(1, maxSide / Math.max(part.width, part.height));
  canvas.width = Math.round(part.width * scale);
  canvas.height = Math.round(part.height * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context || canvas.width === 0 || canvas.height === 0) return null;
  context.drawImage(source, part.x, part.y, part.width, part.height, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

export function readPhoto(read: ReadQr, image: ImageBitmap): string | null {
  const canvas = document.createElement('canvas');
  const whole = { x: 0, y: 0, width: image.width, height: image.height };
  const longest = Math.max(image.width, image.height);
  for (const [n, side] of PHOTO_SIDES.entries()) {
    if (n > 0 && longest <= (PHOTO_SIDES[n - 1] ?? 0)) break;
    const pixels = pixelsOf(canvas, image, whole, side);
    const code = pixels && read(pixels.data, pixels.width, pixels.height);
    if (code) return code;
  }
  return null;
}
