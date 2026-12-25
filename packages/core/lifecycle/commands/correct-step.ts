// lifecycle.step.correct — D-92: a step recorded with a wrong date or proof is put right by a director or PM, with a reason.
// The old row is archived, never deleted (SOP-DEL-02), and the step's note says what it was. The step itself stays
// reached: taking a step back is not possible here. An AI agent proposes the correction, a person accepts it.
import { z } from 'zod';
import { isHandoverOff } from '../../intake/index.ts';
import { Conflict, defineCommand, Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { activeSteps, archiveStep, insertStep, lockActiveSite } from '../repository.ts';
import { installationPlanRule } from '../rules/installation-plan.config.ts';
import { checkStep, stepOf } from '../rules/installation-plan.ts';

export const correctStep = defineCommand({
  name: 'lifecycle.step.correct',
  permission: lifecyclePermissions.correctStep,
  input: z.object({
    siteId: z.uuid(),
    step: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
    doneOn: z.iso.date(),
    /** The proof as it should be: its kind and where it is. */
    evidenceKind: z.enum(installationPlanRule.evidenceKinds),
    evidence: z.string().trim().min(1).max(500),
    reason: z.string().trim().min(1).max(500),
  }),
  describe: (i) => `Correct step ${i.step} of site ${i.siteId} to ${i.doneOn}: ${i.reason}`,
  handle: async (ctx, input) => {
    // The gate Site readiness is the step readiness_confirmed: recorded once, wherever the person chose it.
    const i = { ...input, step: stepOf(input.step) };
    if (ctx.actor.via !== undefined)
      throw new Forbidden(`${lifecyclePermissions.correctStep} (an AI agent proposes it, D-92)`);
    const project = await lockActiveSite(ctx.tx, i.siteId);
    if (!project) throw new NotFound('site', i.siteId);
    const recorded = await activeSteps(ctx.tx, project.id);
    const old = recorded.find((s) => s.step === i.step);
    if (!old) throw new NotFound('site_step', i.step);
    if (i.doneOn > ctx.now.toISOString().slice(0, 10))
      throw new RuleViolation('D-92', 'A recorded step has taken place: its day cannot be ahead');
    if (old.doneOn === i.doneOn && old.evidence === i.evidence && old.evidenceKind === i.evidenceKind)
      throw new Conflict(`"${i.step}" is already recorded like this`);
    checkStep({
      step: i.step,
      reached: recorded.map((s) => s.step),
      standard: project.standard,
      evidence: i.evidence,
      evidenceKind: i.evidenceKind,
      handoverOff: await isHandoverOff(ctx.tx, project),
    });
    const was = [old.doneOn, old.evidence].filter(Boolean).join(', ');
    const row = {
      id: ctx.newId(),
      clientId: project.clientId,
      siteId: project.id,
      step: i.step,
      doneOn: i.doneOn,
      actorId: ctx.actor.id,
      evidence: i.evidence,
      evidenceKind: i.evidenceKind,
      // The old note first: a PO gate closed by a director is known by it (R48).
      note: [old.note, `Corrected, was: ${was}. Reason: ${i.reason}`].filter(Boolean).join(' '),
      // The weekly report counts a step in the week it was recorded; a correction is no new step.
      createdAt: old.createdAt,
    };
    await archiveStep(ctx.tx, old.id, ctx.now);
    await insertStep(ctx.tx, row);
    ctx.emit(
      'lifecycle.step.corrected',
      { siteId: project.id, step: i.step, from: old.doneOn, to: i.doneOn },
      project.clientId,
    );
    return {
      result: { id: row.id },
      audit: {
        objectType: 'site_step',
        objectId: row.id,
        clientId: project.clientId,
        before: old,
        after: { ...row, reason: i.reason },
      },
    };
  },
});
