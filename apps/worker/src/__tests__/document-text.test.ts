// The text of a letter's file, as the central agent gets it. Invented content; the zip is written here by hand.
import { crc32, deflateRawSync } from 'node:zlib';
import writeExcelFile from 'write-excel-file/node';
import { expect, it } from 'vitest';
import { documentText } from '../document-text.ts';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** A zip with one part. */
function zip(name: string, content: Buffer): Uint8Array {
  const data = deflateRawSync(content);
  const file = Buffer.from(name);
  const header = (size: number, signature: number, at: number) => {
    const b = Buffer.alloc(size);
    b.writeUInt32LE(signature, 0);
    b.writeUInt16LE(8, at);
    b.writeUInt32LE(crc32(content), at + 6);
    b.writeUInt32LE(data.length, at + 10);
    b.writeUInt32LE(content.length, at + 14);
    b.writeUInt16LE(file.length, at + 18);
    return b;
  };
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(46 + file.length, 12);
  end.writeUInt32LE(30 + file.length + data.length, 16);
  const parts = [header(30, 0x04034b50, 8), file, data, header(46, 0x02014b50, 10), file, end];
  return new Uint8Array(Buffer.concat(parts));
}
const word = (body: string) => zip('word/document.xml', Buffer.from(`<w:document>${body}</w:document>`));
const cell = (text: string) => `<w:tc><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:tc>`;

it('gives the written text of a Word file, a table line by line, without deleted text and field codes', async () => {
  const file = word(
    '<w:p><w:r><w:t xml:space="preserve">Works at night &amp; on </w:t></w:r><w:r><w:t>Sunday</w:t></w:r></w:p>' +
      '<w:p><w:del><w:r><w:delText>old</w:delText></w:r></w:del><w:r><w:instrText>FIELD</w:instrText></w:r></w:p>' +
      `<w:tbl><w:tr>${cell('Cameras')}${cell('4')}</w:tr><w:tr>${cell('Floor')}${cell('1')}</w:tr></w:tbl>`,
  );
  expect(await documentText(file, DOCX)).toBe('Works at night & on Sunday\n\nCameras | 4\nFloor | 1');
});

it('gives the cells of an Excel file line by line, with its sheet', async () => {
  const day = { value: new Date('2027-02-01T00:00:00Z'), type: Date, format: 'dd/mm/yyyy' };
  const rows = [[{ value: 'Store 01' }, { value: 4, type: Number }, day]];
  const file = new Uint8Array(await writeExcelFile(rows, { sheet: 'Plan' }).toBuffer());
  expect(await documentText(file, XLSX)).toBe('Sheet Plan\nStore 01 | 4 | 2027-02-01');
});

// The oversized file is packed and unpacked here: slow on a busy machine, not wrong.
it(
  'leaves out what is broken, of another type, or unpacks to far more than a document holds',
  { timeout: 40_000 },
  async () => {
    expect(await documentText(new TextEncoder().encode('PK broken'), DOCX)).toBeUndefined();
    expect(await documentText(word('<w:p/>'), 'application/pdf')).toBeUndefined();
    const bomb = Buffer.alloc(41 * 1024 * 1024, 0x20);
    expect(await documentText(zip('word/document.xml', bomb), DOCX)).toBeUndefined();
    expect(await documentText(zip('xl/workbook.xml', bomb), XLSX)).toBeUndefined();
  },
);
