// D-54: what the Friday report says to the client, worked out from the programme tracker. A closed store is left out, a store
// on hold is counted apart, and a date that has passed is never shown as coming; one that sources disagree on is "to be confirmed" (R49) (visual audit, 23 Dec, items 1 and 2).
import type { CaseRow, ProgrammeTrackerRow } from './api.ts';

export const HORIZON_DAYS = 60;
export type StoreState = 'installed' | 'dated' | 'passed' | 'noDate' | 'toConfirm' | 'onHold';
export interface ReportStore {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly country: string;
  readonly state: StoreState;
  /** Installed on, or planned for; null when there is none to show. */
  readonly date: string | null;
  readonly gate: string | null;
  readonly atRisk: boolean;
}
export interface Counts {
  readonly installed: number;
  readonly dated: number;
  readonly preparing: number;
  readonly onHold: number;
  readonly next: ReportStore | undefined;
}

const plus = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);

function toStore(r: ProgrammeTrackerRow, today: string): ReportStore {
  const planned = r.plannedInstallationDate;
  const installed = r.stage === 'installed' || r.stage === 'accepted';
  const state: StoreState =
    r.status === 'on_hold'
      ? 'onHold'
      : installed
        ? 'installed'
        : r.dateToConfirm
          ? 'toConfirm'
          : planned === null
            ? 'noDate'
            : planned < today
              ? 'passed'
              : 'dated';
  return {
    ...{ id: r.siteId, name: r.name, city: r.cityName, country: r.countryCode, state },
    date: state === 'installed' ? (r.stepDates?.installed ?? null) : state === 'dated' ? planned : null,
    gate: state === 'installed' ? null : (r.gates.find((g) => g.status === 'current')?.name ?? null),
    atRisk: r.readinessAtRisk && (state === 'dated' || state === 'noDate'),
  };
}

function count(stores: readonly ReportStore[]): Counts {
  const of = (...states: StoreState[]) => stores.filter((s) => states.includes(s.state));
  return {
    installed: of('installed').length,
    dated: of('dated').length,
    preparing: of('passed', 'noDate', 'toConfirm').length,
    onHold: of('onHold').length,
    next: byDate(of('dated'))[0],
  };
}
const byDate = (stores: readonly ReportStore[]) =>
  [...stores].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));

export function clientReport(rows: readonly ProgrammeTrackerRow[], today: string) {
  const stores = rows
    .filter((r) => r.status !== 'closed')
    .map((r) => toStore(r, today))
    .sort((a, b) => a.country.localeCompare(b.country) || a.name.localeCompare(b.name));
  const [end, weekAgo] = [plus(today, HORIZON_DAYS), plus(today, -7)];
  const of = (state: StoreState) => stores.filter((s) => s.state === state);
  return {
    stores,
    total: count(stores),
    countries: [...new Set(stores.map((s) => s.country))].map((code) => ({
      code,
      ...count(stores.filter((s) => s.country === code)),
    })),
    lastWeek: of('installed').filter((s) => s.date !== null && s.date > weekAgo && s.date <= today).length,
    upcoming: byDate(of('dated').filter((s) => (s.date ?? '') <= end)),
    attention: { atRisk: stores.filter((s) => s.atRisk), passed: of('passed'), noDate: of('noDate') },
    /** Sources disagree on the date: staff settle it first (R49). */
    toConfirm: of('toConfirm'),
  };
}

/** Open tickets the client may see. One without a title written for the client is not printed; staff are told. */
export function clientTickets(
  cases: readonly CaseRow[],
  clientCode: string,
  sites: ReadonlySet<string> | null,
) {
  const open = cases.filter(
    (c) =>
      c.clientCode === clientCode &&
      c.visibility === 'client' &&
      c.status !== 'closed' &&
      (sites === null || (c.siteId !== null && sites.has(c.siteId))),
  );
  return { shown: open.filter((c) => c.clientTitle), untitled: open.filter((c) => !c.clientTitle) };
}
