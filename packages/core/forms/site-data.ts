// SOP-DEL-04 §3 step 4 — the completeness check of the site card: how many required questions the client answers are
// answered, over the store's open forms (Market Input or Site Information Card). Checklist items are the readiness of
// step 6 and questions due by D−2 come later, so neither counts; an answer still "TBC" is not complete.
import { activeRequestsOfSite, requestWithTemplate, type Tx } from './repository.ts';
import { storeView } from './store-view.ts';

/** Null when no form with site data is open. */
export async function siteDataProgress(
  tx: Tx,
  store: { readonly id: string; readonly clientId: string; readonly countryCode: string },
) {
  const forms: string[] = [];
  const open: { key: string; labelEn: string; labelZh: string }[] = [];
  let total = 0;
  for (const r of await activeRequestsOfSite(tx, store.id)) {
    const templateId = (await requestWithTemplate(tx, r.id))?.templateId;
    if (templateId === undefined) continue;
    const view = await storeView(tx, store, { id: r.id, templateId });
    const asked = view.fields.filter(
      (f) =>
        f.required &&
        f.answeredBy === 'market' &&
        f.type !== 'checklist_item' &&
        (f.dueOffset === null || f.dueOffset === 'd_minus_20'),
    );
    if (asked.length === 0) continue;
    forms.push(r.templateName);
    total += asked.length;
    for (const { key, labelEn, labelZh } of asked)
      if (view.missing.includes(key)) open.push({ key, labelEn, labelZh });
  }
  return forms.length === 0 ? null : { forms, total, settled: total - open.length, open };
}
