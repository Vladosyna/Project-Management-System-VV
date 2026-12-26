// forms — an open form of a store as it stands for that store: added items, switched-off questions and set requirements
// (D-72) applied. Shared by what the market owes, the installer's page and the progress of the site data.
import { formView } from './form-view.ts';
import { overrideOf, requirementOf } from './overrides.ts';
import { currentAnswersOf, fieldsOfTemplate, overridesFor, type Tx } from './repository.ts';

interface Store {
  readonly id: string;
  readonly clientId: string;
  readonly countryCode: string;
}

export async function storeView(tx: Tx, store: Store, form: { id: string; templateId: string }) {
  const all = (await fieldsOfTemplate(tx, form.templateId, store.id)).filter((f) => f.archivedAt === null);
  const overrides = await overridesFor(
    tx,
    store,
    all.map((f) => f.id),
  );
  const inForce = all.flatMap((f) => {
    const requirement = requirementOf(f.requirement, overrideOf(f.id, store.id, overrides));
    return requirement === null ? [] : [{ ...f, requirement: requirement as typeof f.requirement }];
  });
  return formView(inForce, await currentAnswersOf(tx, form.id));
}
