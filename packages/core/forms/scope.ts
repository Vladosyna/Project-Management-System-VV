// forms — D-32 / D-37 §1 scope, shared by forms.request.open and forms.siteForms.read: a template applies to a store
// when it is a base template, or one of the store's client (and, if set, its programme and its country).
import { z } from 'zod';
interface Scope {
  clientId: string | null;
  programmeId: string | null;
  countryCode: string | null;
}
interface Store {
  clientId: string;
  programmeId: string | null;
  countryCode: string;
}

export const templateFits = (template: Scope, store: Store) =>
  template.clientId === null ||
  (template.clientId === store.clientId &&
    (template.programmeId === null || template.programmeId === store.programmeId) &&
    (template.countryCode === null || template.countryCode === store.countryCode));

/** D-72: whom an added item or a setting is for. */
export const FieldScope = z.enum(['store', 'market', 'client']);

export const scopeColumns = (
  scope: z.infer<typeof FieldScope>,
  store: { readonly id: string; readonly countryCode: string },
) => ({
  countryCode: scope === 'client' ? null : store.countryCode,
  siteId: scope === 'store' ? store.id : null,
});
