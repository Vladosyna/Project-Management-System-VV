// D-77: a QR code drawn as pixels is read back; a picture without one gives nothing.
import QRCode from 'qrcode';
import { expect, it } from 'vitest';
import { loadQrReader } from '../qr-reader.ts';

function draw(text: string) {
  const { modules } = QRCode.create(text);
  const [cell, edge] = [4, 4];
  const side = (modules.size + 2 * edge) * cell;
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let y = 0; y < side; y += 1)
    for (let x = 0; x < side; x += 1) {
      const [row, column] = [Math.floor(y / cell) - edge, Math.floor(x / cell) - edge];
      const inside = row >= 0 && column >= 0 && row < modules.size && column < modules.size;
      if (inside && modules.get(row, column)) pixels.fill(0, (y * side + x) * 4, (y * side + x) * 4 + 3);
    }
  return { pixels, side };
}

it('reads the serial number from a QR code', async () => {
  const read = await loadQrReader();
  const { pixels, side } = draw('SN-TEST-0001');
  expect(read(pixels, side, side)).toBe('SN-TEST-0001');
});
it('a picture without a code gives nothing', async () => {
  const read = await loadQrReader();
  expect(read(new Uint8ClampedArray(100 * 100 * 4).fill(255), 100, 100)).toBeNull();
});
