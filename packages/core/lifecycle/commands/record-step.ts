// lifecycle.step.record — E3 AC1: a step reached on a project — a base step of SOP-DEL-04 in order, or a gate of
// the project's template — with date, actor and evidence. Readiness and acceptance need
// the client's confirmation: its kind and where it is (AC4, D-70). A go/no-go with open readiness items needs a reason (R36, D-79);
// so does the PO gate without a confirmed PO, from a director (R48, D-84).
import { z } from 'zod';
import { commercialCoverage } from '../../commercial/index.ts';
import { isHandoverOff } from '../../intake/index.ts';
import { Conflict, defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { goNoGoChecklist } from '../open-readiness.ts';
import { lifecyclePermissions } from '../permissions.ts';
import {
  activeSteps,
  archiveStep,
  templateFor,
  insertStep,
  lockActiveSite,
  readinessItemsOf,
} from '../repository.ts';
import { goNoGoRule } from '../rules/go-no-go.config.ts';
import { checkGoNoGo, checkPastGoNoGo } from '../rules/go-no-go.ts';
import { installationPlanRule } from '../rules/installation-plan.config.ts';
import { checkStep, isBaseStep, missingBefore, stepOf } from '../rules/installation-plan.ts';
import { checkPoGate, isPoGate, typedStepCounts } from '../rules/po-gate.ts';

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
    /** R48, D-84: why the PO gate is closed although no confirmed PO covers the store (a director). */
    noPoReason: z.string().trim().min(1).max(500).optional(),
    note: z.string().trim().min(1).max(1000).optional(),
  }),
  describe: (i) => `Record step ${i.step} on ${i.doneOn} for site ${i.siteId}`,
  handle: async (ctx, input) => {
    // The gate Site readiness is the step readiness_confirmed: recorded once, wherever the person chose it.
    const i = { ...input, step: stepOf(input.step) };
    const project = await lockActiveSite(ctx.tx, i.siteId);
    if (!project) throw new NotFound('site', i.siteId);
    if (!isBaseStep(i.step)) {
      const template = await templateFor(ctx.tx, project);
      if (!template?.gates.some((g) => g.key === i.step)) {
        throw new RuleViolation('E3 AC3', `"${i.step}" is not a step or a gate of this project`);
      }
    }
    const withoutPo = isPoGate(i.step)
      ? checkPoGate({
          poConfirmed: Boolean((await commercialCoverage(ctx.tx)).get(project.id)?.po),
          reason: i.noPoReason ?? null,
          roles: ctx.actor.roles,
          isAgent: ctx.actor.via !== undefined,
        })
      : null;
    const recorded = await activeSteps(ctx.tx, project.id);
    // D-84: a step typed on the PO gate before the rule, without a PO, gives way to the director's.
    const replaced = withoutPo
      ? recorded.find((s) => s.step === i.step && !typedStepCounts(s.step, s.note))
      : undefined;
    const reached = recorded.filter((s) => s !== replaced).map((s) => s.step);
    if (reached.includes(i.step)) throw new Conflict(`"${i.step}" is already recorded`);
    const handoverOff = await isHandoverOff(ctx.tx, project);
    const earlier = i.withEarlier ? missingBefore(i.step, reached, handoverOff) : [];
    checkPastGoNoGo({
      earlier,
      doneOn: i.doneOn,
      today: ctx.now.toISOString().slice(0, 10),
      evidence: i.evidence ?? null,
      isAgent: ctx.actor.via !== undefined,
    });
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
      note: [withoutPo, openItems, i.note].filter(Boolean).join(' ') || null,
    };
    if (replaced) await archiveStep(ctx.tx, replaced.id, ctx.now);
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
        before: replaced ?? null,
        after: earlier.length > 0 ? { ...row, withEarlier: before } : row,
      },
    };
  },
});
