// D-40/D-41/D-42 client quotation arithmetic. Time standard per store: partial N + 2 h, full 2N + 2 h, N = the store's
// sensors (models in quotation.config.ts; CBox not counted). Money exact in cents; hours to one decimal. Prices and
// rates are net; under DDP with local VAT each unit price and the rate are grossed up by the VAT (D-41).
import { quotationRule } from './quotation.config.ts';

export interface Devices {
  readonly model: string;
  readonly count: number;
}
export interface Store {
  readonly scope: 'partial' | 'full';
  readonly devices: readonly Devices[];
}

/** D-63: a client's time standard (client × country settings); the default is D-40 / D-42. */
export interface TimeStandard {
  readonly perSensorPartial: number;
  readonly perSensorFull: number;
  readonly perStore: number;
  readonly counted: readonly string[];
}
export const defaultStandard: TimeStandard = {
  perSensorPartial: 1,
  perSensorFull: 2,
  perStore: 2,
  counted: quotationRule.hoursCountModels,
};
/** The time standard of a client's active quotation settings (D-63). */
export const standardOf = (c: {
  readonly hoursPerSensorPartial: string;
  readonly hoursPerSensorFull: string;
  readonly hoursPerStore: string;
  readonly countedModels: readonly string[];
}): TimeStandard => ({
  perSensorPartial: Number(c.hoursPerSensorPartial),
  perSensorFull: Number(c.hoursPerSensorFull),
  perStore: Number(c.hoursPerStore),
  counted: c.countedModels,
});

export const sensorsOf = (devices: readonly Devices[], std: TimeStandard = defaultStandard) =>
  devices.filter((d) => std.counted.includes(d.model)).reduce((n, d) => n + d.count, 0);

/** Hours to one decimal: per store, sensors × hours per sensor (by scope) + hours per store. */
export const standardHours = (stores: readonly Store[], std: TimeStandard = defaultStandard) =>
  Math.round(
    stores.reduce(
      (h, s) =>
        h +
        (s.scope === 'full' ? std.perSensorFull : std.perSensorPartial) * sensorsOf(s.devices, std) +
        std.perStore,
      0,
    ) * 10,
  ) / 10;

/** D-63: hours by hourly rate, one group per rate in the order first met; hours to one decimal. */
export function hoursByRate(stores: readonly { readonly rate: string; readonly hours: number }[]) {
  const byRate = new Map<string, number>();
  for (const s of stores) byRate.set(s.rate, (byRate.get(s.rate) ?? 0) + s.hours);
  return [...byRate].map(([rate, hours]) => ({ rate, hours: Math.round(hours * 10) / 10 }));
}

const cents = (v: string): bigint => {
  const [whole = '0', frac = ''] = v.split('.');
  return BigInt(whole + frac.padEnd(2, '0').slice(0, 2));
};
export const money = (c: bigint) => {
  const s = c.toString().padStart(3, '0');
  return `${s.slice(0, -2)}.${s.slice(-2)}`;
};

/** Net price grossed up by VAT (DDP local VAT), per unit, rounded half up to the cent. */
export function grossUp(net: string, vatRate: string | null): string {
  if (vatRate === null) return money(cents(net));
  const [w = '0', f = ''] = vatRate.split('.');
  const basisPoints = BigInt(w + f.padEnd(2, '0').slice(0, 2));
  return money((cents(net) * (10000n + basisPoints) + 5000n) / 10000n);
}

export interface Line {
  readonly kind: 'device' | 'installation' | 'other';
  readonly label: string;
  readonly unitPrice: string;
  readonly units: number;
}

/** unit price × units per line (units to one decimal), exact; and the sum. */
export function priced(lines: readonly Line[]) {
  const out = lines.map((l) => {
    const sub = (cents(l.unitPrice) * BigInt(Math.round(l.units * 10)) + 5n) / 10n;
    return { ...l, unitPrice: money(cents(l.unitPrice)), subtotal: money(sub), sub };
  });
  const total = out.reduce((a, l) => a + l.sub, 0n);
  return {
    lines: out.map((l) => ({
      kind: l.kind,
      label: l.label,
      unitPrice: l.unitPrice,
      units: l.units,
      subtotal: l.subtotal,
    })),
    subtotal: money(total),
  };
}

/**
 * D-62 (Vlad, 8 Dec): one store's amount by the client's own price list and the time standard — devices × unit price
 * and its standard hours × rate, both grossed up under DDP — for the part a PO covers (all, hardware or installation).
 */
export function storeAmount(
  store: Store,
  part: 'all' | 'hardware' | 'installation',
  prices: readonly { readonly model: string; readonly unitPrice: string }[],
  hourlyRate: string,
  vatRate: string | null,
  std: TimeStandard = defaultStandard,
  /** D-63: the store's own hours (planned or as installed), instead of the time standard. */
  hours?: number,
) {
  const lines: Line[] = [];
  if (part !== 'installation')
    for (const d of store.devices) {
      const p = prices.find((x) => x.model === d.model);
      if (p)
        lines.push({
          kind: 'device',
          label: d.model,
          unitPrice: grossUp(p.unitPrice, vatRate),
          units: d.count,
        });
    }
  if (part !== 'hardware')
    lines.push({
      kind: 'installation',
      label: 'installation',
      unitPrice: grossUp(hourlyRate, vatRate),
      units: hours ?? standardHours([store], std),
    });
  const missing =
    part === 'installation' ? [] : store.devices.filter((d) => !prices.some((p) => p.model === d.model));
  return { amount: priced(lines).subtotal, missingPrices: missing.map((d) => d.model) };
}
