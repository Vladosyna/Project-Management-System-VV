// D-70 — what the store's checklist says about a step the client confirms. Readiness: the Market Input items due before
// installation (D−20 and D−2). Go/no-go: those due at D−2 (R36). Acceptance: the document of the site's standard (installation-plan.config.ts). An optional
// item counts only when it blocks. Decides; never throws.
import { checklistState } from '../../forms/index.ts';
import { goNoGoRule } from './go-no-go.config.ts';
import { installationPlanRule } from './installation-plan.config.ts';

export interface ChecklistItem {
  readonly key: string;
  readonly labelEn: string;
  readonly labelZh: string;
  readonly template: string;
  readonly dueOffset: string | null;
  readonly required: boolean;
  readonly value?: unknown;
  readonly hasFile: boolean;
}

/** Null when the store has no such checklist open. */
export function stepChecklist(step: string, standard: 'L' | 'S', items: readonly ChecklistItem[]) {
  const mine = items.filter((i) =>
    step === 'accepted'
      ? i.template === installationPlanRule.acceptanceEvidence[standard]
      : step === goNoGoRule.step
        ? i.dueOffset === goNoGoRule.itemDueOffset
        : step === 'readiness_confirmed' && (i.dueOffset === 'd_minus_20' || i.dueOffset === 'd_minus_2'),
  );
  const rows = mine
    .map((i) => ({ i, state: checklistState(i.value, i.hasFile) }))
    .filter((r) => r.i.required || r.state !== 'open');
  if (rows.length === 0) return null;
  const open = rows.filter((r) => r.state === 'open' || r.state === 'blocking');
  return {
    total: rows.length,
    settled: rows.length - open.length,
    open: open.map(({ i }) => ({ key: i.key, labelEn: i.labelEn, labelZh: i.labelZh })),
  };
}
