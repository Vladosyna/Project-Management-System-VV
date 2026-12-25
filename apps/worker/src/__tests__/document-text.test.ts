// The text of a letter's file, as the central agent gets it. Invented content; the zip is written here by hand.
import { crc32, deflateRawSync } from 'node:zlib';
import writeExcelFile from 'write-excel-file/node';
import { expect, it } from 'vitest';
import { documentText } from '../document-text.ts';

/** A PDF starts a thread each time and the oversized file is packed and unpacked: slow on a busy machine, not wrong. */
const SLOW = 40_000;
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

/** One page that shows `lines`; `content` replaces what the page draws. */
function pdf(lines: string[], content?: string): Uint8Array {
  const draw = content ?? `BT /F1 12 Tf 50 700 Td ${lines.map((l) => `(${l}) Tj 0 -20 Td`).join(' ')} ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${String(draw.length)} >>\nstream\n${draw}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /TestFont >>',
  ];
  let file = '%PDF-1.4\n';
  const places = objects.map((o, n) => {
    const at = file.length;
    file += `${String(n + 1)} 0 obj\n${o}\nendobj\n`;
    return `${String(at).padStart(10, '0')} 00000 n \n`;
  });
  const table = file.length;
  file += `xref\n0 6\n0000000000 65535 f \n${places.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\n`;
  return new TextEncoder().encode(`${file}startxref\n${String(table)}\n%%EOF`);
}

it(
  'gives the text of a PDF line by line; a scan and a broken file give nothing',
  { timeout: SLOW },
  async () => {
    const order = pdf(['Order for Store 01', '4 cameras on 2027-02-01']);
    expect(await documentText(order, 'application/pdf')).toBe('Order for Store 01\n4 cameras on 2027-02-01');
    // The caller still has its bytes: the thread got a copy.
    expect(order.byteLength).toBeGreaterThan(0);
    expect(await documentText(pdf([], '0 0 100 100 re f'), 'application/pdf')).toBeUndefined();
    expect(await documentText(new TextEncoder().encode('%PDF- broken'), 'application/pdf')).toBeUndefined();
  },
);

it(
  'leaves out what is broken, of another type, or unpacks to far more than a document holds',
  { timeout: SLOW },
  async () => {
    expect(await documentText(new TextEncoder().encode('PK broken'), DOCX)).toBeUndefined();
    expect(await documentText(word('<w:p/>'), 'image/jpeg')).toBeUndefined();
    const bomb = Buffer.alloc(41 * 1024 * 1024, 0x20);
    expect(await documentText(zip('word/document.xml', bomb), DOCX)).toBeUndefined();
    expect(await documentText(zip('xl/workbook.xml', bomb), XLSX)).toBeUndefined();
  },
);
