// D-66 (2), Vlad 18 Dec — a store's share of an installer quote or invoice: its own lines plus the lines common to the
// document, split equally over the document's stores. Cents are exact: the rest of the split goes to the first store.

export interface ShareLine {
  readonly siteId: string | null;
  /** Signed, 2 decimals ("-10.00" for a deduction). */
  readonly amount: string;
}

export const toCents = (v: string): bigint => {
  const neg = v.startsWith('-');
  const [whole = '0', frac = ''] = (neg ? v.slice(1) : v).split('.');
  const c = BigInt(whole + frac.padEnd(2, '0').slice(0, 2));
  return neg ? -c : c;
};

export const fmtCents = (c: bigint): string => {
  const neg = c < 0n;
  const s = (neg ? -c : c).toString().padStart(3, '0');
  return `${neg ? '-' : ''}${s.slice(0, -2)}.${s.slice(-2)}`;
};

/** Cents per store, in the order of `siteIds`. A line naming a store outside the list is refused (programming error). */
export function documentShares(siteIds: readonly string[], lines: readonly ShareLine[]): Map<string, bigint> {
  const out = new Map<string, bigint>(siteIds.map((id) => [id, 0n]));
  let common = 0n;
  for (const l of lines) {
    if (l.siteId === null) {
      common += toCents(l.amount);
      continue;
    }
    const was = out.get(l.siteId);
    if (was === undefined) throw new Error(`line names store ${l.siteId}, which the document does not cover`);
    out.set(l.siteId, was + toCents(l.amount));
  }
  if (siteIds.length === 0) return out;
  const n = BigInt(siteIds.length);
  const each = common / n;
  const rest = common - each * n;
  siteIds.forEach((id, i) => out.set(id, (out.get(id) ?? 0n) + each + (i === 0 ? rest : 0n)));
  return out;
}
