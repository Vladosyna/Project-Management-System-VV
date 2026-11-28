// SOP-DEL-02 §3–§5 — examples: where a file goes for Standard L and S (anonymised names).
import { describe, expect, it } from 'vitest';
import { sopPath } from '../sop-path.ts';

const base = {
  clientName: 'Client A',
  countryCode: 'PT',
  cityName: 'Lisbon',
  projectId: 'CLIENTA-PT-LIS-001',
  siteName: 'Store 001',
  sopFolder: '01',
  originalName: 'PO-1.pdf',
} as const;
const root = ['0交付中心项目文档', '3-海外连锁项目资料归档', 'Client A', 'Portugal'];

describe('SOP-DEL-02 file path', () => {
  it('S: one flat site folder under the country, the file prefixed with its slot', () => {
    expect(sopPath({ ...base, standard: 'S' })).toEqual({
      folders: [...root, 'CLIENTA-PT-LIS-001 Store 001'],
      fileName: '01_PO-1.pdf',
    });
  });

  it('S: an existing slot prefix is not doubled', () => {
    expect(sopPath({ ...base, standard: 'S', originalName: '01_PO-1.pdf' }).fileName).toBe('01_PO-1.pdf');
  });

  it('L: city, project and the numbered lifecycle folder; the name is kept', () => {
    expect(sopPath({ ...base, standard: 'L', sopFolder: '06', originalName: 'Report.pdf' })).toEqual({
      folders: [...root, 'Lisbon', 'CLIENTA-PT-LIS-001 Store 001', '06_Installation'],
      fileName: 'Report.pdf',
    });
  });

  it('slashes in names never create extra folders', () => {
    expect(sopPath({ ...base, standard: 'S', siteName: 'Mall 1/2', originalName: 'a/b.pdf' })).toEqual({
      folders: [...root, 'CLIENTA-PT-LIS-001 Mall 1-2'],
      fileName: '01_a-b.pdf',
    });
  });
});
