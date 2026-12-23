// D-77: what a scanned label may say. Invented codes only.
import { expect, it } from 'vitest';
import { codeWords } from '../label.ts';

it.each([
  ['the bare code', 'ab-0001', 'AB-0001'],
  ['a line with the serial number and the MAC', 'SN:VV0001;MAC:AA:BB:CC:00:00:01', 'VV0001'],
  ['a link', 'https://example.com/d?sn=VV0001&m=G6', 'VV0001'],
  ['several lines', 'Model: G6\nS/N: VV0001', 'VV0001'],
])('finds the code in %s', (_, raw, code) => {
  expect(codeWords(raw)).toContain(code);
});

it('reads a long text no further than 20 words', () => {
  const long = Array.from({ length: 100 }, (_, i) => `WORD${String(i)}`).join(' ');
  expect(codeWords(long).length).toBeLessThanOrEqual(20);
});
