// 03-engineering-rules §7: the ending and the first bytes decide, not what the browser says.
import { expect, it } from 'vitest';
import { filePolicy } from '../file-policy.config.ts';
import { kindOfFile } from '../file-kind.ts';

const bytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));

it.each([
  ['photo.JPG', '\u00ff\u00d8\u00ff\u00e0', 'image/jpeg'],
  ['photo.png', '\u0089PNG\r\n', 'image/png'],
  ['IMG_1.HEIC', '\0\0\0\u0018ftypheic', 'image/heic'],
  ['plan.v2.pdf', '%PDF-1.7', 'application/pdf'],
  ['plan.dwg', 'AC1032', 'image/vnd.dwg'],
  ['photos.zip', 'PK\u0003\u0004', 'application/zip'],
])('%s is accepted as what it is', (name, start, mime) => {
  expect(kindOfFile(name, bytes(start))).toBe(mime);
  expect(filePolicy.mimeTypes).toContain(mime);
});

it.each([
  ['photo.jpg', 'MZ\u0090'],
  ['page.pdf', '<html>'],
  ['page.html', '<html>'],
  ['drawing.svg', '<svg'],
  ['noending', '%PDF-1.7'],
  ['constructor', 'x'],
  ['empty.pdf', ''],
])('%s is refused', (name, start) => {
  expect(kindOfFile(name, bytes(start))).toBeUndefined();
});
