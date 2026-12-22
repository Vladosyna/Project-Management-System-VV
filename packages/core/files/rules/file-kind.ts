// 03-engineering-rules §7: what a file from outside really is. The name's ending gives the type and the first bytes must
// fit it, so a program renamed to .jpg is refused; what the browser says about the type is not used.
import type { filePolicy } from './file-policy.config.ts';

type Mime = (typeof filePolicy.mimeTypes)[number];
const ascii = (data: Uint8Array, from: number, to: number) => String.fromCharCode(...data.subarray(from, to));
const zip = (d: Uint8Array) => ascii(d, 0, 4) === 'PK\u0003\u0004';
const jpeg = (d: Uint8Array) => d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff;
const heic = (d: Uint8Array) =>
  ascii(d, 4, 8) === 'ftyp' && ['heic', 'heix', 'mif1', 'msf1'].includes(ascii(d, 8, 12));

const KINDS = new Map<string, { mime: Mime; fits: (data: Uint8Array) => boolean }>([
  ['jpg', { mime: 'image/jpeg', fits: jpeg }],
  ['jpeg', { mime: 'image/jpeg', fits: jpeg }],
  ['png', { mime: 'image/png', fits: (d) => ascii(d, 0, 4) === '\u0089PNG' }],
  ['heic', { mime: 'image/heic', fits: heic }],
  ['pdf', { mime: 'application/pdf', fits: (d) => ascii(d, 0, 5) === '%PDF-' }],
  ['dwg', { mime: 'image/vnd.dwg', fits: (d) => ascii(d, 0, 4) === 'AC10' }],
  ['docx', { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', fits: zip }],
  ['xlsx', { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', fits: zip }],
  ['zip', { mime: 'application/zip', fits: zip }],
]);
export const OUTSIDE_FILE_ENDINGS: readonly string[] = [...KINDS.keys()];

/** The accepted type of a file from outside; undefined when it is not one OCS accepts. */
export function kindOfFile(name: string, data: Uint8Array): Mime | undefined {
  const kind = KINDS.get(name.slice(name.lastIndexOf('.') + 1).toLowerCase());
  return kind?.fits(data) ? kind.mime : undefined;
}
