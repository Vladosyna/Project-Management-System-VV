// lifecycle.step.record — E3 AC1: a step reached on a project — a base step of SOP-DEL-04 in order, or a gate of
// the project's template — with date, actor and evidence. Readiness and acceptance need
// the client's confirmation: its kind and where it is (AC4, D-70). A go/no-go with open readiness items needs a reason (R36, D-79).
import { z } from 'zod';
import { isHandoverOff } from '../../intake/index.ts';
import { Conflict, defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { goNoGoChecklist } from '../open-readiness.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { activeSteps, templateFor, insertStep, lockActiveSite, readinessItemsOf } from '../repository.ts';
import { goNoGoRule } from '../rules/go-no-go.config.ts';
import { checkGoNoGo } from '../rules/go-no-go.ts';
import { installationPlanRule } from '../rules/installation-plan.config.ts';
import { checkStep, isBaseStep, missingBefore } from '../rules/installation-plan.ts';

export const recordStep = defineCommand({
  name: 'lifecycle.step.record',
  permission: lifecyclePermissions.recordStep,
  input: z.object({
    siteId: z.uuid(),
    step: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
    doneOn: z.iso.date(),
    evidence: z.string().trim().min(1).max(500).optional(),
    /** D-70: where the proof is; needed with readiness_confirmed and accepted. */
    evidenceKind: z.enum(installationPlanRule.evidenceKinds).optional(),
    /** The person saw which earlier steps are missing and records them too, with this date and proof. */
    withEarlier: z.boolean().default(false),
    /** R36, D-79: why the go/no-go is recorded although readiness items are open (a PM or director). */
    openItemsReason: z.string().trim().min(1).max(500).optional(),
    note: z.string().trim().min(1).max(1000).optional(),
  }),
  describe: (i) => `Record step ${i.step} on ${i.doneOn} for site ${i.siteId}`,
  handle: async (ctx, i) => {
    const project = await lockActiveSite(ctx.tx, i.siteId);
    if (!project) throw new NotFound('site', i.siteId);
    if (!isBaseStep(i.step)) {
      const template = await templateFor(ctx.tx, project);
      if (!template?.gates.some((g) => g.key === i.step)) {
        throw new RuleViolation('E3 AC3', `"${i.step}" is not a step or a gate of this project`);
      }
    }
    const reached = (await activeSteps(ctx.tx, project.id)).map((s) => s.step);
    if (reached.includes(i.step)) throw new Conflict(`"${i.step}" is already recorded`);
    const handoverOff = await isHandoverOff(ctx.tx, project);
    const earlier = i.withEarlier ? missingBefore(i.step, reached, handoverOff) : [];
    checkStep({
      step: i.step,
      reached: [...reached, ...earlier],
      standard: project.standard,
      evidence: i.evidence ?? null,
      evidenceKind: i.evidenceKind ?? null,
      handoverOff,
    });
    if (i.evidenceKind !== undefined && i.evidence === undefined)
      throw new RuleViolation('D-70', 'Say where the proof is: which e-mail, file or record');
    // R36: only a go/no-go still to be acted on; recorded with a later step, the installation has taken place.
    const checklist =
      i.step === goNoGoRule.step
        ? goNoGoChecklist(
            project,
            await readinessItemsOf(ctx.tx, [project.id], { type: 'checklist_item' }),
            ctx.now,
          )
        : null;
    const openItems = checkGoNoGo({
      open: checklist?.open.map((o) => o.labelEn) ?? [],
      reason: i.openItemsReason ?? null,
      roles: ctx.actor.roles,
      isAgent: ctx.actor.via !== undefined,
    });
    const rowOf = (step: string) => ({
      id: ctx.newId(),
      clientId: project.clientId,
      siteId: project.id,
      step,
      doneOn: i.doneOn,
      actorId: ctx.actor.id,
      evidence: i.evidence ?? null,
      evidenceKind: i.evidenceKind ?? null,
      note: i.note ?? null,
      createdAt: ctx.now,
    });
    const before = earlier.map(rowOf);
    const row = {
      ...rowOf(i.step),
      ...(openItems ? { note: [openItems, i.note].filter(Boolean).join(' ') } : {}),
    };
    for (const r of [...before, row]) {
      await insertStep(ctx.tx, r);
      ctx.emit(
        'lifecycle.step.recorded',
        { siteId: project.id, step: r.step, doneOn: r.doneOn },
        project.clientId,
      );
    }
    return {
      result: { id: row.id },
      audit: {
        objectType: 'site_step',
        objectId: row.id,
        clientId: project.clientId,
        before: null,
        after: earlier.length > 0 ? { ...row, withEarlier: before } : row,
      },
    };
  },
});
