// What the Intake tab saves on the Handover Card. The form shows only part of Annex B; the sections it does not show
// (filled by an AI agent) go back as they were, and a field emptied on the form is emptied on the card.
type Content = object & { readonly identification?: object };

export const cardContent = (saved: Content | undefined, shown: Readonly<Record<string, string>>) => ({
  ...saved,
  identification: {
    ...saved?.identification,
    ...Object.fromEntries(Object.entries(shown).map(([k, v]) => [k, v.trim() || undefined])),
  },
});

/** SOP-DEL-01 §6 items A1…G1. */
export const CODES = [
  'A1',
  'A2',
  'A3',
  'A4',
  'A5',
  'A6',
  'A7',
  'A8',
  'B1',
  'B2',
  'B3',
  'B4',
  'C1',
  'C2',
  'C3',
  'C4',
  'C5',
  'C6',
  'D1',
  'D2',
  'D3',
  'E1',
  'E2',
  'E3',
  'E4',
  'E5',
  'E6',
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'G1',
] as const;
export type Code = (typeof CODES)[number];
export const TYPES = ['new', 'poc', 'poc_to_rollout', 'expansion', 'add_points', 'supply_only'] as const;
export type CardType = (typeof TYPES)[number];

/** Annex B §3 and §8 as the form holds them: plain text, empty = not filled. */
export const ROLES = [
  'decision_maker',
  'project_owner',
  'day_to_day',
  'integrator_landlord',
  'incumbent_vendor',
  'vv_presales',
  'installer_partner',
] as const;
export type StakeholderRow = Readonly<
  Record<'role' | 'name' | 'title' | 'email' | 'phone' | 'language' | 'canApprove', string>
>;
export type OpenItemRow = Readonly<Record<'question' | 'ownerId' | 'due', string>>;
export interface Lists {
  readonly stakeholders: readonly StakeholderRow[];
  readonly openItems: readonly OpenItemRow[];
  /** "Nothing to list" is an answer, given explicitly (Annex B). */
  readonly noOpenItems: boolean;
}
export interface SavedLists {
  readonly stakeholders?: readonly Partial<StakeholderRow>[];
  readonly openItems?: { readonly items?: readonly OpenItemRow[]; readonly none?: true };
}

export const NEW_STAKEHOLDER: StakeholderRow = {
  role: 'decision_maker',
  name: '',
  title: '',
  email: '',
  phone: '',
  language: '',
  canApprove: '',
};

export const listsOf = (saved: SavedLists | undefined): Lists => ({
  stakeholders: (saved?.stakeholders ?? []).map((s) => ({ ...NEW_STAKEHOLDER, ...s })),
  openItems: saved?.openItems?.items ?? [],
  noOpenItems: saved?.openItems?.none === true,
});

/** An empty row is dropped; a half-filled one is sent, so that the server asks for the rest. */
export function listContent(l: Lists) {
  const filled = l.stakeholders.filter((s) => Object.entries(s).some(([k, v]) => k !== 'role' && v.trim()));
  const items = l.openItems.filter((o) => Object.values(o).some((v) => v.trim()));
  return {
    stakeholders: filled.length
      ? filled.map((s) => Object.fromEntries(Object.entries(s).filter(([, v]) => v.trim())))
      : undefined,
    openItems: l.noOpenItems ? { none: true } : items.length ? { items } : undefined,
  };
}
