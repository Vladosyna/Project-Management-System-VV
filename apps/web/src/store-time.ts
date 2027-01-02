// D-108: a test sheet gives the time on the clock of the store, whoever types it in and wherever they sit. Written and shown by
// the same zone, a time always reads back as it stood on the sheet. A country not listed here is read as UTC.
const ZONES: Readonly<Record<string, string>> = {
  ...{ AT: 'Europe/Vienna', BE: 'Europe/Brussels', BG: 'Europe/Sofia', CH: 'Europe/Zurich' },
  ...{ CN: 'Asia/Shanghai', CZ: 'Europe/Prague', DE: 'Europe/Berlin', DK: 'Europe/Copenhagen' },
  ...{ EE: 'Europe/Tallinn', ES: 'Europe/Madrid', FI: 'Europe/Helsinki', FR: 'Europe/Paris' },
  ...{ GB: 'Europe/London', GR: 'Europe/Athens', HR: 'Europe/Zagreb', HU: 'Europe/Budapest' },
  ...{ ID: 'Asia/Jakarta', IE: 'Europe/Dublin', IT: 'Europe/Rome', LT: 'Europe/Vilnius' },
  ...{ LU: 'Europe/Luxembourg', LV: 'Europe/Riga', NL: 'Europe/Amsterdam', NO: 'Europe/Oslo' },
  ...{ PL: 'Europe/Warsaw', PT: 'Europe/Lisbon', RO: 'Europe/Bucharest', SE: 'Europe/Stockholm' },
  ...{ SI: 'Europe/Ljubljana', SK: 'Europe/Bratislava', TR: 'Europe/Istanbul', UA: 'Europe/Kyiv' },
};
export const storeZone = (countryCode: string): string => ZONES[countryCode] ?? 'UTC';

/** The date and time on the store's clock: 2026-12-19 and 17:30. */
export function storeClock(iso: string, countryCode: string): { day: string; time: string } {
  const text = new Date(iso).toLocaleString('sv-SE', { timeZone: storeZone(countryCode) });
  return { day: text.slice(0, 10), time: text.slice(11, 16) };
}

/** The moment of a store's date and time; undefined for a day or an hour that does not exist. */
export function storeMoment(day: string, time: string, countryCode: string): string | undefined {
  const asUtc = Date.parse(`${day}T${time}:00Z`);
  if (Number.isNaN(asUtc) || new Date(asUtc).toISOString().slice(0, 10) !== day) return undefined;
  const offsetAt = (at: number) => {
    const c = storeClock(new Date(at).toISOString(), countryCode);
    return Date.parse(`${c.day}T${c.time}:00Z`) - at;
  };
  const at = asUtc - offsetAt(asUtc - offsetAt(asUtc));
  const iso = new Date(at).toISOString();
  return storeClock(iso, countryCode).time === time ? iso : undefined;
}
