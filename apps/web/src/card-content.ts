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
