// E11 AC3: the programme tracker as a CSV file, built from the rows of lifecycle.programmeTracker.read and the
// cited column config (programme-tracker-columns.config.ts). Headers are the stable column keys and gate names, so
// the file reads the same whatever the viewer's language. UTF-8 with a BOM so Excel opens it correctly; RFC 4180:
// every field quoted, quotes doubled; a leading = + - @ is neutralised so a spreadsheet never runs a cell as a formula.
import { programmeTrackerColumns as config } from '../rules/programme-tracker-columns.config.ts';
import type { programmeTracker } from './programme-tracker.ts';

export type ProgrammeTrackerRow = Awaited<ReturnType<(typeof programmeTracker)['handle']>>[number];
export interface CommercialStatus {
  readonly poCount: number;
  readonly poEur: string;
  readonly dpia: string | null;
  readonly lpa: string | null;
}

const BOM = String.fromCharCode(0xfeff);
const cell = (v: string) =>
  `"${(v !== '' && '=+-@'.includes(v.charAt(0)) ? `'${v}` : v).replace(/"/g, '""')}"`;
const text = (v: string | number | boolean | null | undefined): string =>
  v === null || v === undefined || v === false ? '' : v === true ? 'yes' : String(v);

/** E11 AC3: the export as a table of text cells — shared by the CSV and the XLSX file, so both carry the same columns. */
export interface ProgrammeTrackerTable {
  readonly head: readonly string[];
  readonly rows: readonly (readonly string[])[];
  /** Indexes of the columns that hold a YYYY-MM-DD date (blank when not yet recorded). */
  readonly dateColumns: ReadonlySet<number>;
}

export function programmeTrackerTable(
  rows: readonly ProgrammeTrackerRow[],
  /** Per site id; omit when the actor may not read commercial data — the commercial columns are left out. */
  commercial?: ReadonlyMap<string, CommercialStatus>,
): ProgrammeTrackerTable {
  const gates = new Map<string, string>();
  for (const r of rows) for (const g of r.gates) if (!gates.has(g.key)) gates.set(g.key, g.name);
  const head = [
    ...config.columns.map((c) => c.key),
    ...gates.values(),
    ...(commercial ? config.commercial : []),
  ];
  const lines = rows.map((r) => [
    ...config.columns.map((c) => text('step' in c ? r.stepDates[c.step] : r[c.from])),
    ...[...gates.keys()].map((key) => {
      const g = r.gates.find((x) => x.key === key);
      return g ? [g.status, g.doneOn ?? ''].filter(Boolean).join(' ') : '';
    }),
    ...(commercial ? config.commercial.map((k) => text(commercial.get(r.siteId)?.[k])) : []),
  ]);
  const dateColumns = new Set<number>();
  config.columns.forEach((c, i) => {
    if ('step' in c || 'date' in c) dateColumns.add(i);
  });
  return { head, rows: lines, dateColumns };
}

export function programmeTrackerCsv(
  rows: readonly ProgrammeTrackerRow[],
  commercial?: ReadonlyMap<string, CommercialStatus>,
): string {
  const { head, rows: lines } = programmeTrackerTable(rows, commercial);
  return `${BOM}${[head, ...lines].map((l) => l.map(cell).join(',')).join('\r\n')}\r\n`;
}
