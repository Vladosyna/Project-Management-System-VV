// Reads every sheet of an XLSX workbook into plain rows for the parsers (E10). Reading only; nothing is stored.
import readXlsxFile from 'read-excel-file/node';
import type { Cell, Sheet } from './ledger.ts';

export async function readWorkbook(path: string): Promise<Sheet[]> {
  const sheets = await readXlsxFile(path);
  return sheets.map((s) => ({ name: s.sheet, rows: s.data }));
}
