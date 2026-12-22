// lifecycle.formRechecks.read — R43 (D-37 decision 5; market-input-in-ocs.md §3), for the hourly alert run: what changed
// on the stores' submitted forms after they were accepted, and the go/no-go a change takes back. From D−2 a go/no-go is
// taken back when a readiness item changed after it was recorded and is not settled now (SOP-DEL-04 §3 steps 6–7); a
// better answer leaves it. Installed projects are left alone. The system actor only.
import { z } from 'zod';
import { submittedForms } from '../../forms/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { activeSites, goNoGoSteps, readinessItemsOf } from '../repository.ts';
import { formRecheckRule } from '../rules/form-recheck.config.ts';
import { stepChecklist } from '../rules/step-checklist.ts';
import { workingDaysToInstallation } from './installation-countdown.ts';

export const formRechecks = defineQuery({
  name: 'lifecycle.formRechecks.read',
  permission: lifecyclePermissions.formRechecks,
  input: z.object({}),
  handle: async (ctx) => {
    const forms = await submittedForms(ctx.tx);
    const siteIds = [...new Set(forms.map((f) => f.siteId))];
    const steps = await goNoGoSteps(ctx.tx, siteIds);
    const items = await readinessItemsOf(ctx.tx, siteIds, { type: 'checklist_item' });
    return (await activeSites(ctx.tx))
      .filter((s) => siteIds.includes(s.id))
      .map((s) => {
        const days = workingDaysToInstallation(s.plannedInstallationDate, ctx.now, s.countryCode);
        const late = days !== null && days <= formRecheckRule.reopenDays;
        const mine = steps.filter((st) => st.siteId === s.id);
        const installed = mine.some((st) => st.step === formRecheckRule.endsAt && !st.archivedAt);
        const go = mine.find((st) => st.step === formRecheckRule.reopens && !st.archivedAt);
        const own = forms.filter((f) => f.siteId === s.id);
        const open = stepChecklist(
          'readiness_confirmed',
          s.standard,
          items
            .filter((i) => i.siteId === s.id)
            .map((i) => ({ ...i, required: i.requirement !== 'optional' })),
        )?.open.map((i) => i.key);
        const lost =
          go && late && !installed
            ? own
                .flatMap((f) => f.changedAfter(go.createdAt))
                .filter((c) => c.topic === 'readiness' && open?.includes(c.key))
            : [];
        return {
          siteId: s.id,
          projectId: s.projectId,
          late,
          forms: own.map(({ requestId, revision, waiting, changed }) => ({
            requestId,
            revision,
            changed: waiting && !installed ? changed : [],
          })),
          /** The go/no-go to take back, and the items that no longer hold. */
          reopen: go && lost.length > 0 ? { stepId: go.id, items: lost.map((c) => c.labelEn) } : null,
          /** Taken back earlier and recorded again since (or installed): its alert can go. */
          settledSteps:
            go || installed
              ? mine.filter((st) => st.step === formRecheckRule.reopens && st.archivedAt).map((st) => st.id)
              : [],
        };
      });
  },
});
