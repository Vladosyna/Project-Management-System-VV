import { describe, expect, it } from 'vitest';
import { csvCell } from '../csv-cell.ts';

describe('csvCell (security review, 25 Dec)', () => {
  it('quotes a field and doubles its quotes', () => {
    expect(csvCell('Store "North" 1')).toBe('"Store ""North"" 1"');
    expect(csvCell('')).toBe('""');
  });

  it('never lets a value run as a formula in Excel', () => {
    expect(csvCell('=HYPERLINK("https://example.invalid","x")')).toBe(
      '"\'=HYPERLINK(""https://example.invalid"",""x"")"',
    );
    for (const v of ['+1+1', '-2+3', '@SUM(A1)', '\t=1', '\r=1'])
      expect(csvCell(v).startsWith(`"'`)).toBe(true);
    expect(csvCell('Store = 1')).toBe('"Store = 1"');
  });
});
