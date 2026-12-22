// MI-6: a workbook a market returned, as plain text cells for forms.marketWorkbook.compare. Reading only: formulas give
// their stored result and are never run, nothing is stored. A date cell becomes YYYY-MM-DD, a tick box Yes or No.
import readXlsxFile from 'read-excel-file/node';

/** Above this a file is refused: a workbook of a whole market is far smaller. */
export const WORKBOOK_BYTES = 5 * 1024 * 1024;

const text = (cell: unknown): string => {
  if (cell instanceof Date) return cell.toISOString().slice(0, 10);
  if (typeof cell === 'boolean') return cell ? 'Yes' : 'No';
  return typeof cell === 'string' || typeof cell === 'number' ? String(cell) : '';
};

/** Undefined when the file is not an Excel workbook (.xlsx). */
export async function readWorkbook(
  file: Uint8Array,
): Promise<{ name: string; rows: string[][] }[] | undefined> {
  const sheets = await readXlsxFile(Buffer.from(file)).catch(() => undefined);
  return sheets?.map((s) => ({ name: s.sheet, rows: s.data.map((row) => row.map(text)) }));
}
