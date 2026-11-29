// E11 AC3: the XLSX builder — same columns as the CSV (one per gate), a bold frozen header, text that never runs as
// a formula, and key dates as real Excel dates. Anonymised values only.
import { describe, expect, it } from 'vitest';
import { readXlsxParts } from '@ocs/testing';
import { programmeTrackerXlsx } from '../reports.ts';

const table = {
  head: ['projectId', 'site', 'cardReceived', 'Gate 1'],
  rows: [['CLIENTA-ES-MAD-001', '=HYPERLINK("x")', '2026-11-20', 'passed 2026-11-26']],
  dateColumns: new Set([2]),
};

describe('programmeTrackerXlsx (E11 AC3)', async () => {
  const parts = readXlsxParts(await programmeTrackerXlsx(table));
  const sheet = parts.get('xl/worksheets/sheet1.xml') ?? '';
  const strings = parts.get('xl/sharedStrings.xml') ?? '';
  const styles = parts.get('xl/styles.xml') ?? '';

  it('writes the header and one column per table column, gates included', () => {
    for (const h of [...table.head, 'CLIENTA-ES-MAD-001', 'passed 2026-11-26']) expect(strings).toContain(h);
    expect(sheet).toMatch(/<c r="D2"/);
  });

  it('makes the header bold and frozen', () => {
    expect(styles).toMatch(/<b\s*\/>/);
    expect(sheet).toMatch(/<pane [^>]*ySplit="1"[^>]*state="frozen"/);
  });

  it('writes a leading = as text, never as a formula', () => {
    expect(sheet).not.toContain('<f>');
    expect(strings).toContain('<t>=HYPERLINK("x")</t>');
    expect(sheet).toMatch(/<c r="B2" s="\d+" t="s">/);
    expect(styles).toContain('formatCode="@"');
  });

  it('writes a key date as a real date (serial number with a date format)', () => {
    // 2026-11-20 is Excel serial 46346.
    expect(sheet).toMatch(/<c r="C2" s="\d+"><v>46346<\/v><\/c>/);
    expect(styles).toContain('formatCode="yyyy-mm-dd"');
  });
});
