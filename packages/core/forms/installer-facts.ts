// E12 AC2 — what a store's forms say to an installer: the site answers, and the readiness items as the market answered them.
import { plainAnswer } from './answer-text.ts';
import { formView } from './form-view.ts';
import { installerFactKeys } from './installer-facts.config.ts';
import { overrideOf, requirementOf } from './overrides.ts';
import {
  activeRequestsOfSite,
  currentAnswersOf,
  fieldsOfTemplate,
  overridesFor,
  requestWithTemplate,
  type Tx,
} from './repository.ts';

export async function installerFacts(tx: Tx, store: { id: string; clientId: string; countryCode: string }) {
  const facts: { key: string; label: string; answer: string | null }[] = [];
  const readiness: { label: string; answer: string | null }[] = [];
  for (const r of await activeRequestsOfSite(tx, store.id)) {
    const templateId = (await requestWithTemplate(tx, r.id))?.templateId;
    if (templateId === undefined) continue;
    const all = (await fieldsOfTemplate(tx, templateId, store.id)).filter((f) => f.archivedAt === null);
    const overrides = await overridesFor(
      tx,
      store,
      all.map((f) => f.id),
    );
    const inForce = all.flatMap((f) => {
      const requirement = requirementOf(f.requirement, overrideOf(f.id, store.id, overrides));
      return requirement === null ? [] : [{ ...f, requirement: requirement as typeof f.requirement }];
    });
    for (const f of formView(inForce, await currentAnswersOf(tx, r.id)).fields.filter((x) => x.applies)) {
      const answer = f.answer ? plainAnswer(f.type, f.answer.value) : null;
      if ((installerFactKeys as readonly string[]).includes(f.key))
        facts.push({ key: f.key, label: f.labelEn, answer });
      if (f.type === 'checklist_item' && f.dueOffset !== null && f.dueOffset !== 'before_calibration')
        readiness.push({ label: f.labelEn, answer });
    }
  }
  const order = (key: string) => (installerFactKeys as readonly string[]).indexOf(key);
  return { facts: facts.sort((a, b) => order(a.key) - order(b.key)), readiness };
}
