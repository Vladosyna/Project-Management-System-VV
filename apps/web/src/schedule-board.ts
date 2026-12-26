// The four weeks of the schedule board (D-69): its days, and the stores with a date on it, one line per market.
import type { BoardJob } from '@ocs/ui';
import type { ScheduledStore } from './api.ts';

const DAY_MS = 86_400_000;
export const BOARD_DAYS = 28;

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (date: string, days: number) => iso(Date.parse(date) + days * DAY_MS);
export const isDate = (value: string) => !Number.isNaN(Date.parse(value));

/** The Monday of the week of a date. */
export const mondayOf = (date: string) => addDays(date, -((new Date(date).getUTCDay() + 6) % 7));

export interface MarketRow {
  readonly country: string;
  readonly installers: readonly string[];
  /** Public holidays of the market, as days of the board. */
  readonly holidays: readonly number[];
  readonly jobs: readonly (Omit<BoardJob, 'note'> & { readonly status: BoardNote })[];
}
export type BoardNote = ScheduledStore['status'] | 'installed' | 'atRisk' | 'holiday';

export function marketRows(
  rows: readonly ScheduledStore[],
  start: string,
  atRisk: ReadonlySet<string>,
  holidays: readonly { readonly date: string; readonly countryCode: string }[] = [],
): MarketRow[] {
  const dayOf = (date: string) => Math.round((Date.parse(date) - Date.parse(start)) / DAY_MS);
  const placed = rows.flatMap((r) => {
    // An installed store stands on its real day, whatever its plan said.
    const on = r.installedOn ?? (r.status === 'unscheduled' ? null : r.date);
    if (on === null) return [];
    const day = dayOf(on);
    return day >= 0 && day < BOARD_DAYS ? [{ r, day }] : [];
  });
  return [...new Set(placed.map((p) => p.r.countryCode))].sort().map((country) => {
    const here = placed.filter((p) => p.r.countryCode === country);
    const free = holidays.filter((h) => h.countryCode === country).map((h) => dayOf(h.date));
    return {
      country,
      holidays: free,
      installers: [...new Set(here.flatMap((p) => p.r.installer ?? []))].sort(),
      jobs: here.map(({ r, day }) => {
        const status: BoardNote = r.installedOn
          ? 'installed'
          : r.status === 'blocked'
            ? r.status
            : free.includes(day)
              ? 'holiday'
              : atRisk.has(r.siteId)
                ? 'atRisk'
                : r.status;
        const tone =
          status === 'blocked' || status === 'holiday'
            ? 'breach'
            : status === 'atRisk'
              ? 'risk'
              : status === 'confirmed' || status === 'installed'
                ? 'ok'
                : 'progress';
        return { id: r.siteId, name: r.name, day, status, tone };
      }),
    };
  });
}
