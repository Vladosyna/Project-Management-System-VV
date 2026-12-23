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

/** The longest side read: enough for a label held in front of the camera, and quick on a phone. */
const MAX_SIDE = 1000;

/** One frame of the camera, or a photo, as pixels. */
export function pixelsOf(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  width: number,
  height: number,
): ImageData | null {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context || canvas.width === 0 || canvas.height === 0) return null;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}
