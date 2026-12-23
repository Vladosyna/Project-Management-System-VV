// R44 (D-59) — evaluator. Reads only ./stock-check.config.ts. Decides; never throws.
import { stockCheckRule } from './stock-check.config.ts';

export interface StockNeed {
  readonly siteId: string;
  /** The installer job's date, else the planned installation date. */
  readonly date: string | null;
  /** Working days from today to that date; null without one. */
  readonly workingDays: number | null;
  readonly reached: readonly string[];
  readonly partnerId: string | null;
  /** Catalogue code → how many the plan needs. */
  readonly planned: ReadonlyMap<string, number>;
  /** Catalogue code → how many were delivered or sent to the store. */
  readonly atStore: ReadonlyMap<string, number>;
}

/**
 * Goods named by catalogue code count for that code; goods named only by model (`G6`, no colour) fill any code of the model
 * that is still open, in the plan's order.
 */
export function coveredAtStore(
  planned: ReadonlyMap<string, number>,
  goods: readonly { readonly name: string; readonly count: number }[],
  modelOf: (code: string) => string | undefined,
): Map<string, number> {
  const left = new Map<string, number>();
  for (const g of goods) left.set(g.name.toUpperCase(), (left.get(g.name.toUpperCase()) ?? 0) + g.count);
  const covered = new Map<string, number>();
  const take = (code: string, name: string | undefined) => {
    const key = name?.toUpperCase() ?? '';
    const n = Math.min((planned.get(code) ?? 0) - (covered.get(code) ?? 0), left.get(key) ?? 0);
    covered.set(code, (covered.get(code) ?? 0) + n);
    left.set(key, (left.get(key) ?? 0) - n);
  };
  for (const code of planned.keys()) take(code, code);
  for (const code of planned.keys()) take(code, modelOf(code));
  return covered;
}

/** D-81: devices sent for several stores together, not at one of them yet; named by catalogue code or model. */
export interface SharedGoods {
  readonly siteIds: readonly string[];
  readonly model: string | null;
  readonly count: number;
}

export interface Shortfall {
  readonly itemCode: string;
  readonly short: number;
}

/**
 * What each store is short of; stores outside the window are left out. An installer's stock serves the earliest
 * installation first, after the devices of a shipment the store shares, taken in the same order; also when that one is not in the window yet to be checked itself (a store without a date takes none).
 */
export function stockShortfalls(
  needs: readonly StockNeed[],
  /** `partnerId:itemCode` → on hand and on its way. */
  installerStock: ReadonlyMap<string, number>,
  shared: readonly SharedGoods[] = [],
  modelOf: (code: string) => string | undefined = () => undefined,
): Map<string, Shortfall[]> {
  const free = new Map(installerStock);
  const pools = shared.map((g) => ({ ...g }));
  const out = new Map<string, Shortfall[]>();
  const due = needs
    .filter((n) => n.date !== null && !n.reached.includes(stockCheckRule.alertEndsAt))
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.siteId.localeCompare(b.siteId));
  for (const n of due) {
    const short: Shortfall[] = [];
    for (const [itemCode, planned] of n.planned) {
      let missing = Math.max(planned - (n.atStore.get(itemCode) ?? 0), 0);
      const names = [itemCode, modelOf(itemCode)].map((x) => x?.toUpperCase());
      for (const pool of pools) {
        if (!pool.siteIds.includes(n.siteId) || !pool.model || !names.includes(pool.model.toUpperCase()))
          continue;
        const part = Math.min(missing, pool.count);
        pool.count -= part;
        missing -= part;
      }
      const key = `${n.partnerId ?? ''}:${itemCode}`;
      const taken = Math.min(missing, Math.max(free.get(key) ?? 0, 0));
      if (taken > 0) free.set(key, (free.get(key) ?? 0) - taken);
      if (missing > taken) short.push({ itemCode, short: missing - taken });
    }
    if (n.workingDays !== null && n.workingDays <= stockCheckRule.days) out.set(n.siteId, short);
  }
  return out;
}
