// D-37 decision 4 — a template field as it stands for one store: switched off, or required / optional instead of what
// the template says. The store's own setting beats its market's (client × country), and that beats the client's. The template stays untouched.
interface Override {
  readonly fieldId: string;
  readonly siteId: string | null;
  readonly countryCode: string | null;
  readonly action: 'disable' | 'enable' | 'change';
  readonly requirement: string | null;
}

/** The setting that counts for a field: `overrides` are the active ones of the store, its market and client, newest first. */
export const overrideOf = <T extends Override>(fieldId: string, siteId: string, overrides: readonly T[]) =>
  overrides.find((o) => o.fieldId === fieldId && o.siteId === siteId) ??
  overrides.find((o) => o.fieldId === fieldId && o.siteId === null && o.countryCode !== null) ??
  overrides.find((o) => o.fieldId === fieldId && o.countryCode === null);

/** The requirement in force; null = switched off. */
export function requirementOf(field: string, override: Override | undefined): string | null {
  if (override?.action === 'disable') return null;
  return override?.action === 'change' ? (override.requirement ?? field) : field;
}
