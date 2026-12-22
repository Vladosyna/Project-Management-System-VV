// lifecycle.goNoGo.reopen — R43 (D-37 decision 5; market-input-in-ocs.md §3): takes a recorded go/no-go back because a
// readiness item no longer holds. The step is archived, never deleted, with the items in the audit record; a person
// records the go/no-go again. System only (worker, from lifecycle.formRechecks.read).
import { z } from 'zod';
import { defineCommand, NotFound } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { activeSteps, archiveStep, lockActiveSite } from '../repository.ts';
import { formRecheckRule } from '../rules/form-recheck.config.ts';

export const reopenGoNoGo = defineCommand({
  name: 'lifecycle.goNoGo.reopen',
  permission: lifecyclePermissions.reopenGoNoGo,
  input: z.object({
    siteId: z.uuid(),
    stepId: z.uuid(),
    items: z.array(z.string().min(1).max(300)).min(1).max(100),
  }),
  describe: (i) => `Reopen the go/no-go of site ${i.siteId}: ${i.items.join(', ')}`,
  handle: async (ctx, i) => {
    const project = await lockActiveSite(ctx.tx, i.siteId);
    const step = (await activeSteps(ctx.tx, i.siteId)).find(
      (s) => s.id === i.stepId && s.step === formRecheckRule.reopens,
    );
    if (!project || !step) throw new NotFound('site_step', i.stepId);
    await archiveStep(ctx.tx, step.id, ctx.now);
    ctx.emit(
      'lifecycle.goNoGo.reopened',
      { siteId: project.id, stepId: step.id, items: i.items },
      project.clientId,
    );
    return {
      result: { id: step.id },
      audit: {
        objectType: 'site_step',
        objectId: step.id,
        clientId: project.clientId,
        before: step,
        after: { archivedAt: ctx.now, rule: formRecheckRule.cite, items: i.items },
      },
    };
  },
});
