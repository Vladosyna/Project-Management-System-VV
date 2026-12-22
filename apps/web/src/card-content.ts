// What the Intake tab saves on the Handover Card. The form shows only part of Annex B; the sections it does not show
// (filled by an AI agent) go back as they were, and a field emptied on the form is emptied on the card.
type Content = Readonly<Record<string, unknown>> & { readonly identification?: object };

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
