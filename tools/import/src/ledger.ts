// E10 AC1: the project ledger workbook — a summary of the knowledge base (KB), used to prove the import on live data
// before the full KB transfer. Per project two sheets, "<project> sites" and "<project> money"; columns are found by
// their header, not their position. Every cell is scrubbed for credentials (E10 AC2) before anything else sees it.
import { scrub } from './scrub.ts';

export type Cell = string | number | boolean | Date | null;
export interface Sheet {
  readonly name: string;
  readonly rows: readonly (readonly Cell[])[];
}
export interface LedgerSite {
  readonly row: number;
  readonly unit: string;
  readonly market: string;
  readonly scope: string;
  readonly installStatus: string;
  readonly evidence: string;
  readonly asOf: string;
  readonly note: string;
}
export interface LedgerMoney {
  readonly row: number;
  readonly kind: string;
  readonly ref: string;
  readonly counterparty: string;
  readonly amount: string;
  readonly currency: string;
  readonly date: string;
  readonly status: string;
}
export interface LedgerProject {
  readonly key: string;
  readonly sites: LedgerSite[];
  readonly money: LedgerMoney[];
}
export interface Credential {
  readonly sheet: string;
  readonly row: number;
  readonly column: string;
}
export interface Ledger {
  readonly projects: LedgerProject[];
  readonly credentials: Credential[];
  readonly ignoredSheets: string[];
}

const text = (c: Cell | undefined): string => {
  if (c === null || c === undefined) return '';
  if (c instanceof Date) return c.toISOString().slice(0, 10);
  return String(c).trim();
};

function table(sheet: Sheet, credentials: Credential[]) {
  const [head = [], ...body] = sheet.rows;
  const headers = head.map((h) => text(h).toLowerCase());
  return body
    .map((r, i) => {
      const get = (name: string) => {
        const col = headers.indexOf(name);
        if (col === -1) return '';
        const clean = scrub(text(r[col]));
        if (clean.removed) credentials.push({ sheet: sheet.name, row: i + 2, column: name });
        return clean.text;
      };
      return { row: i + 2, get, empty: r.every((c) => text(c) === '') };
    })
    .filter((r) => !r.empty);
}

export function parseLedger(sheets: readonly Sheet[]): Ledger {
  const projects = new Map<string, LedgerProject>();
  const credentials: Credential[] = [];
  const ignoredSheets: string[] = [];
  const project = (key: string) => {
    const found = projects.get(key) ?? { key, sites: [], money: [] };
    projects.set(key, found);
    return found;
  };
  for (const sheet of sheets) {
    const m = /^(.+) (sites|money)$/i.exec(sheet.name.trim());
    if (!m) {
      ignoredSheets.push(sheet.name);
      continue;
    }
    const p = project((m[1] ?? '').trim().toLowerCase());
    for (const r of table(sheet, credentials)) {
      if (m[2]?.toLowerCase() === 'sites')
        p.sites.push({
          row: r.row,
          unit: r.get('site / unit'),
          market: r.get('market'),
          scope: r.get('scope'),
          installStatus: r.get('install status'),
          evidence: r.get('ev.'),
          asOf: r.get('as of'),
          note: r.get('note'),
        });
      else
        p.money.push({
          row: r.row,
          kind: r.get('kind'),
          ref: r.get('ref'),
          counterparty: r.get('counterparty'),
          amount: r.get('amount'),
          currency: r.get('ccy'),
          date: r.get('date'),
          status: r.get('status'),
        });
    }
  }
  return { projects: [...projects.values()], credentials, ignoredSheets };
}
