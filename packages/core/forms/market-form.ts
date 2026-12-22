// forms — one store's form as the market has it (MI-5): its questions in force, answers, what is missing, and whether it
// can be submitted. Shared by the market's page and its submission, so the button and the rule never disagree.
import { formView } from './form-view.ts';
import { overrideOf, requirementOf } from './overrides.ts';
import {
  currentAnswersOf,
  marketFields,
  type marketSettings,
  type RequestStatus,
  type Tx,
} from './repository.ts';
import { isSubmitted } from './revisions.ts';

export async function marketFormOf(
  tx: Tx,
  request: { id: string; siteId: string; templateId: string; status: RequestStatus },
  settings: Awaited<ReturnType<typeof marketSettings>>,
) {
  const fields = (await marketFields(tx, request.templateId, request.siteId)).flatMap((f) => {
    const requirement = requirementOf(f.requirement, overrideOf(f.id, request.siteId, settings));
    return requirement === null ? [] : [{ ...f, requirement: requirement as typeof f.requirement }];
  });
  const view = formView(fields, await currentAnswersOf(tx, request.id));
  // A checklist item that comes later is an answer (D-70): it holds the installation, not the submission.
  const settled = new Set(
    view.fields.filter((f) => f.type === 'checklist_item' && f.answer !== null).map((f) => f.key),
  );
  return {
    ...view,
    /** Submitted and not returned: it can still be changed, each change is recorded. */
    submitted: isSubmitted(request.status),
    /** What has to be answered before it can be submitted. */
    toSubmit: view.missing.filter((key) => !settled.has(key)),
  };
}
