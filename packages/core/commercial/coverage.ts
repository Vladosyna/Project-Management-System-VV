// What the confirmed commercial records say about each store, for the Lifecycle gates (Vlad, 9 Dec: "the country DPIA is
// confirmed, the store still says Not started"). A store has a PO when a confirmed client PO was entered on it or links
// it (D-44 (3)); it has a DPIA / LPA when its own latest confirmed one is approved, or else its country's (D-45, D-62).
// Each value is the record date, or null. Read in the caller's transaction, so RLS applies.
import { sitesWithRecords } from './repository.ts';

type Tx = Parameters<typeof sitesWithRecords>[0];

export interface StoreCoverage {
  readonly po: string | null;
  readonly dpia: string | null;
  readonly lpa: string | null;
}

const earliest = (dates: readonly string[]) => [...dates].sort()[0] ?? null;

export async function commercialCoverage(tx: Tx): Promise<Map<string, StoreCoverage>> {
  const { sites, records, countries, links } = await sitesWithRecords(tx);
  const out = new Map<string, StoreCoverage>();
  for (const s of sites) {
    const confirmed = records.filter((r) => r.confirmedAt !== null);
    const pos = confirmed.filter(
      (r) =>
        r.kind === 'client_po' &&
        (r.siteId === s.id || links.some((l) => l.recordId === r.id && l.siteId === s.id)),
    );
    const approved = (kind: 'dpia' | 'lpa') => {
      const own = confirmed
        .filter((r) => r.kind === kind && r.siteId === s.id)
        .sort((a, b) => b.recordDate.localeCompare(a.recordDate))[0];
      if (own) return own.status === 'approved' ? own.recordDate : null;
      const country = countries.find(
        (c) => c.clientId === s.clientId && c.countryCode === s.countryCode && c.kind === kind,
      );
      return country?.status === 'approved' ? country.recordDate : null;
    };
    out.set(s.id, {
      po: earliest(pos.map((r) => r.recordDate)),
      dpia: approved('dpia'),
      lpa: approved('lpa'),
    });
  }
  return out;
}
