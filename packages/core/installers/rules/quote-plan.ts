// I2 (D-58) — quote ↔ plan: a store the installer quoted that is not in the plan, or the reverse. Decides; never throws.
export type QuotePlanGap = 'quoted_not_planned' | 'quoted_not_open' | 'planned_not_quoted';

export interface QuotePlanInput {
  readonly quoted: boolean;
  /** Invoiced, and the visit was not skipped. */
  readonly visited: boolean;
  /** The store has a planned installation date. */
  readonly planned: boolean;
  /** Store status (I4): on hold and closed stores are out of the plan. */
  readonly status: 'open' | 'on_hold' | 'closed';
  /** The market has a confirmed quote; without one, no store "misses" its quote. */
  readonly marketQuoted: boolean;
}

export function quotePlanGap(i: QuotePlanInput): QuotePlanGap | null {
  if (i.visited) return null; // From here the invoice check (R42) answers.
  if (i.quoted && i.status !== 'open') return 'quoted_not_open';
  if (i.quoted && !i.planned) return 'quoted_not_planned';
  if (!i.quoted && i.planned && i.status === 'open' && i.marketQuoted) return 'planned_not_quoted';
  return null;
}
