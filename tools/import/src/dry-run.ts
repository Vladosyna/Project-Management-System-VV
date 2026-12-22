// E10 AC1 (D-34 C7): the dry run — nothing is written. Each ledger project is matched to an OCS client (short code or
// name), each site row to an OCS store (Project ID or store name inside the unit text), and each money row to an E13
// record kind. What would be created goes to the PM for confirmation; money only ever as a proposal a person confirms
// (D-34 N2). Rows with no OCS target are listed, so gaps in the model show up before the full KB transfer.
import type { Ledger, LedgerMoney, LedgerSite } from './ledger.ts';

export interface OcsClient {
  readonly id: string;
  readonly shortCode: string;
  readonly name: string;
}
export interface OcsSite {
  readonly id: string;
  readonly clientId: string;
  readonly projectId: string;
  readonly name: string;
}
/** Where a money row goes in OCS. `commercial.*` are E13 records; the others are proposals in their own module. */
export type Target =
  | 'commercial.client_po'
  | 'commercial.client_invoice'
  | 'commercial.price_list'
  | 'installers.quote'
  | 'installers.supplier_invoice'
  | 'shipments.shipment'
  | 'commercial.client_quote';
const KINDS: Record<string, Target> = {
  'customer po': 'commercial.client_po',
  'po from client': 'commercial.client_po',
  'customer order': 'commercial.client_po',
  'client po': 'commercial.client_po',
  po: 'commercial.client_po',
  invoice: 'commercial.client_invoice',
  'client invoice': 'commercial.client_invoice',
  'pro forma': 'commercial.client_invoice',
  'customer proforma': 'commercial.client_invoice',
  'price list': 'commercial.price_list',
  'supplier quote': 'installers.quote',
  'supplier invoice': 'installers.supplier_invoice',
  shipment: 'shipments.shipment',
  'quote to client': 'commercial.client_quote',
  'customer quote': 'commercial.client_quote',
};
/** Targets OCS can write today through a command; the others are reported as "model exists, import later". */
export const WRITABLE: ReadonlySet<Target> = new Set([
  'commercial.client_po',
  'commercial.client_invoice',
  'commercial.price_list',
  'commercial.client_quote',
  'installers.quote',
  'shipments.shipment',
]);
const NO_DATA = 'not in kb';

export interface SiteLine {
  readonly row: number;
  readonly unit: string;
  readonly match: { siteId: string; projectId: string } | null;
  /** matched → a feed comment on that store; unmatched → an action for the PM to match or create the store. */
  readonly becomes: 'feed_comment' | 'pm_action';
}
export interface MoneyLine {
  readonly row: number;
  readonly ref: string;
  readonly becomes: Target | 'skipped_no_data' | 'no_target';
  readonly writable: boolean;
  readonly kind: string;
  readonly hasAmount: boolean;
}
export interface ProjectReport {
  readonly key: string;
  readonly client: { id: string; shortCode: string } | null;
  readonly sites: SiteLine[];
  readonly money: MoneyLine[];
}
export interface DryRunReport {
  readonly projects: ProjectReport[];
  readonly totals: {
    projects: number;
    clientsMatched: number;
    siteRows: number;
    sitesMatched: number;
    moneyRows: number;
    proposals: number;
    laterTargets: number;
    skipped: number;
    noTarget: number;
    credentialsRemoved: number;
  };
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

function matchSite(row: LedgerSite, sites: readonly OcsSite[]) {
  const unit = norm(row.unit);
  const hit =
    sites.find((s) => unit.includes(norm(s.projectId))) ??
    sites.find((s) => norm(s.name).length >= 4 && unit.includes(norm(s.name)));
  return hit ? { siteId: hit.id, projectId: hit.projectId } : null;
}

function moneyLine(m: LedgerMoney): MoneyLine {
  const kind = norm(m.kind);
  const target = KINDS[kind];
  const becomes = kind === NO_DATA ? 'skipped_no_data' : (target ?? 'no_target');
  const writable = target !== undefined && WRITABLE.has(target);
  return { row: m.row, ref: m.ref, kind: m.kind, becomes, writable, hasAmount: /\d/.test(m.amount) };
}

export function dryRun(
  ledger: Ledger,
  clients: readonly OcsClient[],
  sites: readonly OcsSite[],
): DryRunReport {
  const projects = ledger.projects.map((p): ProjectReport => {
    const key = norm(p.key);
    const c = clients.find((x) => norm(x.shortCode) === key || norm(x.name) === key) ?? null;
    const own = c ? sites.filter((s) => s.clientId === c.id) : [];
    return {
      key: p.key,
      client: c ? { id: c.id, shortCode: c.shortCode } : null,
      sites: p.sites.map((s) => {
        const match = matchSite(s, own);
        return { row: s.row, unit: s.unit, match, becomes: match ? 'feed_comment' : 'pm_action' };
      }),
      money: p.money.map(moneyLine),
    };
  });
  const all = <T>(pick: (p: ProjectReport) => readonly T[]) => projects.flatMap(pick);
  const money = all((p) => p.money);
  return {
    projects,
    totals: {
      projects: projects.length,
      clientsMatched: projects.filter((p) => p.client).length,
      siteRows: all((p) => p.sites).length,
      sitesMatched: all((p) => p.sites).filter((s) => s.match).length,
      moneyRows: money.length,
      proposals: money.filter((m) => m.writable).length,
      laterTargets: money.filter(
        (m) => !m.writable && m.becomes !== 'skipped_no_data' && m.becomes !== 'no_target',
      ).length,
      skipped: money.filter((m) => m.becomes === 'skipped_no_data').length,
      noTarget: money.filter((m) => m.becomes === 'no_target').length,
      credentialsRemoved: ledger.credentials.length,
    },
  };
}
