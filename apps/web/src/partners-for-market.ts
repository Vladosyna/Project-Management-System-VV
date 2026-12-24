// Installers work across borders: a store may be fitted by a company of another country. All of them can be chosen, those
// that work in the store's country first; the others say where they are from.
import { countryName } from './dates.ts';

export interface PartnerChoice {
  readonly id: string;
  readonly name: string;
  readonly countryCode: string;
  readonly workCountries: readonly string[] | null;
}

export function partnersForMarket(
  partners: readonly PartnerChoice[],
  country: string,
  language: Parameters<typeof countryName>[1],
): { id: string; label: string }[] {
  const worksHere = (p: PartnerChoice) =>
    p.countryCode === country || p.workCountries?.includes(country) === true;
  const local = partners.filter(worksHere);
  const others = partners.filter((p) => !worksHere(p));
  return [
    ...local.map((p) => ({ id: p.id, label: p.name })),
    ...others.map((p) => ({ id: p.id, label: `${p.name} · ${countryName(p.countryCode, language)}` })),
  ];
}
