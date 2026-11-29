// E11 AC3 (D-34 C5): the programme tracker as a CSV download, replacing the hand-kept tracker. Internal staff only:
// lifecycle.programmeTracker.read grants no client or partner role, so an external user gets 403 (deny by default,
// RLS on every row). The E13 commercial columns are added only when the actor may also read commercial data.
// The XLSX file (approved 29 Nov) carries the same table: write-excel-file writes every text cell as a string with
// the Text (@) format, never as a formula, so a leading = + - @ stays plain text; key dates are real Excel dates.
import type { Actor } from '@ocs/contracts';
import { portfolio } from '@ocs/core/commercial';
import { Forbidden } from '@ocs/core/kernel';
import {
  programmeTracker,
  programmeTrackerCsv,
  programmeTrackerTable,
  type CommercialStatus,
  type ProgrammeTrackerTable,
} from '@ocs/core/lifecycle';
import type { Runtime } from '@ocs/core/runtime';
import writeExcelFile, { type Row } from 'write-excel-file/node';

export async function programmeTrackerFile(
  rt: Pick<Runtime, 'kernel'>,
  actor: Actor,
  filter: Record<string, string>,
  today: string,
  format: 'csv' | 'xlsx' = 'csv',
): Promise<{ filename: string; body: string | Uint8Array<ArrayBuffer> }> {
  const rows = await rt.kernel.read(programmeTracker, actor, filter);
  let commercial: Map<string, CommercialStatus> | undefined;
  try {
    commercial = new Map((await rt.kernel.read(portfolio, actor, {})).map((p) => [p.siteId, p]));
  } catch (err) {
    if (!(err instanceof Forbidden)) throw err;
  }
  const country = filter.countryCode ? `-${filter.countryCode}` : '';
  return {
    filename: `programme-tracker${country}-${today}.${format}`,
    body:
      format === 'csv'
        ? programmeTrackerCsv(rows, commercial)
        : await programmeTrackerXlsx(programmeTrackerTable(rows, commercial)),
  };
}

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** YYYY-MM-DD by character position: no regex over a cell value (semgrep regex_dos). */
const isIsoDate = (v: string) =>
  v.length === 10 &&
  v[4] === '-' &&
  v[7] === '-' &&
  [0, 1, 2, 3, 5, 6, 8, 9].every((i) => v.charCodeAt(i) >= 48 && v.charCodeAt(i) <= 57);

/** E11 AC3: one sheet, bold frozen header row, one column per table column (gates included), dates as dates. */
export async function programmeTrackerXlsx(table: ProgrammeTrackerTable): Promise<Uint8Array<ArrayBuffer>> {
  const head: Row = table.head.map((value) => ({ value, type: String, format: '@', fontWeight: 'bold' }));
  const body: Row[] = table.rows.map((r) =>
    r.map((value, i) =>
      value === ''
        ? null
        : table.dateColumns.has(i) && isIsoDate(value)
          ? { value: new Date(`${value}T00:00:00Z`), type: Date, format: 'yyyy-mm-dd' }
          : { value, type: String, format: '@' },
    ),
  );
  const buffer = await writeExcelFile([head, ...body], {
    sheet: 'Programme tracker',
    stickyRowsCount: 1,
  }).toBuffer();
  return new Uint8Array(buffer);
}
