// R36: the store's checklist as the go/no-go sees it, for the step command and the Lifecycle tab alike.
import { localDateIn } from '../calendar/index.ts';
import { readinessItemsOf } from './repository.ts';
import { goNoGoRule } from './rules/go-no-go.config.ts';
import { goNoGoIsPast } from './rules/go-no-go.ts';
import { stepChecklist } from './rules/step-checklist.ts';

type Items = Awaited<ReturnType<typeof readinessItemsOf>>;

/** An item counts as required unless its field is optional. */
export const asChecklist = (items: Items) =>
  items.map((i) => ({ ...i, required: i.requirement !== 'optional' }));

/** Null when the store has no such checklist, or the installation day is over. */
export function goNoGoChecklist(
  project: { readonly standard: 'L' | 'S'; readonly plannedInstallationDate: string | null },
  items: Items,
  now: Date,
) {
  if (goNoGoIsPast(project.plannedInstallationDate, localDateIn(now, 'UTC'))) return null;
  return stepChecklist(goNoGoRule.step, project.standard, asChecklist(items));
}
