// The text of a Word, Excel or PDF file that came with a letter, for the central agent (D-88, D-95). Reading only: formulas and
// macros are never run, pictures and hidden instructions of the format are left out. The files come from outside, so the
// parts are unpacked here under a ceiling first: a small file can unpack to more than the server has.
import { Worker } from 'node:worker_threads';
import { inflateRawSync } from 'node:zlib';
import readXlsxFile from 'read-excel-file/node';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const PDF = 'application/pdf';
export const READABLE: readonly string[] = [DOCX, XLSX, PDF];
/** A larger file is mostly pictures, and one that unpacks to more is no document a person wrote. */
export const READ_MAX = 5 * 1024 * 1024;
const UNPACKED_MAX = 40 * 1024 * 1024;
const PARTS_MAX = 2000;
const PDF_PAGES = 50;
const PDF_MS = 20_000;
const PDF_MEMORY = 400 * 1024 * 1024;

/** The parts of a zip whose name `wanted` accepts; throws when they are more than the ceiling or the file is broken. */
function partsOf(file: Uint8Array, wanted: (name: string) => boolean): Map<string, Buffer> {
  const buf = Buffer.from(file.buffer, file.byteOffset, file.byteLength);
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error('not a zip file');
  const count = buf.readUInt16LE(end + 10);
  if (count > PARTS_MAX) throw new Error('too many parts');
  const parts = new Map<string, Buffer>();
  let left = UNPACKED_MAX;
  let at = buf.readUInt32LE(end + 16);
  for (let n = 0; n < count; n++) {
    const nameLength = buf.readUInt16LE(at + 28);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLength);
    if (wanted(name)) {
      const local = buf.readUInt32LE(at + 42);
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const packed = buf.subarray(start, start + buf.readUInt32LE(at + 20));
      const deflated = buf.readUInt16LE(at + 10) === 8;
      const data = deflated ? inflateRawSync(packed, { maxOutputLength: Math.max(left, 1) }) : packed;
      left -= data.byteLength;
      if (left < 0) throw new Error('unpacks to too much');
      parts.set(name, data);
    }
    at += 46 + nameLength + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return parts;
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (xml: string) =>
  xml.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(\w{2,4}));/gi, (all, dec, hex, name) => {
    const code = dec ? Number(dec) : hex ? Number.parseInt(String(hex), 16) : undefined;
    if (code !== undefined) return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    return NAMED[String(name)] ?? all;
  });

/** Only the written text: field codes and text deleted under tracked changes stand in other elements. */
function wordText(file: Uint8Array): string {
  const xml = partsOf(file, (n) => n === 'word/document.xml').get('word/document.xml');
  if (!xml) throw new Error('not a Word document');
  let text = '';
  for (const [piece, written] of xml
    .toString('utf8')
    .matchAll(/<w:t(?: [^<>]*)?>([^<]*)<\/w:t>|<\/w:p>|<\/w:tc>|<\/w:tr>|<w:(?:tab|br)(?: [^<>]*)?\/>/g)) {
    if (written !== undefined) text += plain(written);
    else if (piece === '</w:tr>') text = `${text.replace(/ \| $/, '')}\n`;
    else if (piece === '</w:p>' || piece.startsWith('<w:br')) text += '\n';
    else text = `${text.trimEnd()} | `;
  }
  return text;
}

const cellText = (cell: unknown): string => {
  if (cell instanceof Date) return cell.toISOString().slice(0, 10);
  if (typeof cell === 'boolean') return cell ? 'Yes' : 'No';
  return typeof cell === 'string' || typeof cell === 'number' ? String(cell) : '';
};

async function sheetText(file: Uint8Array): Promise<string> {
  partsOf(file, () => true); // the ceiling, before the library unpacks it
  const sheets = await readXlsxFile(Buffer.from(file));
  return sheets
    .map((s) => {
      const rows = s.data.map((row) => row.map(cellText));
      return [`Sheet ${s.sheet}`, ...rows.filter((r) => r.some(Boolean)).map((r) => r.join(' | '))].join(
        '\n',
      );
    })
    .join('\n\n');
}

/** A scan has no text and gives an empty one. The thread is stopped when it takes too long or too much memory. */
function pdfText(file: Uint8Array): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const thread = new Worker(new URL('./pdf-text.thread.ts', import.meta.url), {
      workerData: { file, pages: PDF_PAGES },
      resourceLimits: { maxOldGenerationSizeMb: 256 },
      // What the reader says about a broken file may quote it, and the log holds no content.
      ...{ stdout: true, stderr: true, env: {} },
    });
    // The limit above does not count unpacked data, so what the whole process takes on top is watched as well.
    const before = process.memoryUsage.rss();
    const until = Date.now() + PDF_MS;
    const watch = setInterval(() => {
      if (Date.now() < until && process.memoryUsage.rss() - before < PDF_MEMORY) return;
      reject(new Error('the PDF takes too much time or memory'));
      void thread.terminate();
    }, 50);
    thread.once('message', (text: string) => {
      resolve(text);
      void thread.terminate();
    });
    thread.once('error', reject);
    thread.once('exit', () => {
      clearInterval(watch);
      reject(new Error('the PDF gave no text'));
    });
  });
}

/** Undefined when the file cannot be read as text; the letter itself is then read without it. */
export async function documentText(file: Uint8Array, mimeType: string): Promise<string | undefined> {
  if (file.byteLength > READ_MAX || !READABLE.includes(mimeType)) return undefined;
  try {
    const read = mimeType === DOCX ? wordText : mimeType === XLSX ? sheetText : pdfText;
    const text = await read(file);
    return text.replaceAll(/\n{3,}/g, '\n\n').trim() || undefined;
  } catch {
    return undefined;
  }
}
