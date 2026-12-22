// lifecycle.siteLifecycle.read — E3: a project's steps, its gates (passed / current / not started), the planned
// installation date and R9 readiness, for the Lifecycle tab and the overview stage.
import { z } from 'zod';
import { isHandoverOff } from '../../intake/index.ts';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { activeSteps, findActiveSite, readinessItemsOf, templateFor } from '../repository.ts';
import { installationPlanRule } from '../rules/installation-plan.config.ts';
import { optionalSteps } from '../rules/installation-plan.ts';
import { stepChecklist } from '../rules/step-checklist.ts';
import { gateCoverage, lifecycleView } from './lifecycle-view.ts';
import { commercialCoverage } from '../../commercial/index.ts';

export const siteLifecycle = defineQuery({
  name: 'lifecycle.siteLifecycle.read',
  permission: lifecyclePermissions.siteLifecycle,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) => {
    const project = await findActiveSite(ctx.tx, i.siteId);
    if (!project) throw new NotFound('site', i.siteId);
    const steps = await activeSteps(ctx.tx, project.id);
    const template = await templateFor(ctx.tx, project);
    const view = lifecycleView({
      steps,
      gates: template?.gates ?? [],
      plannedInstallationDate: project.plannedInstallationDate,
      countryCode: project.countryCode,
      now: ctx.now,
      covered: gateCoverage((await commercialCoverage(ctx.tx)).get(project.id)),
    });
    const items = (await readinessItemsOf(ctx.tx, [project.id], { type: 'checklist_item' })).map((i) => ({
      ...i,
      required: i.requirement !== 'optional',
    }));
    return {
      stage: view.stage,
      steps,
      baseSteps: installationPlanRule.baseSteps,
      /** Base steps no later step needs. */
      optionalSteps: optionalSteps(await isHandoverOff(ctx.tx, project)),
      /** D-70: what the store's checklist says about each step the client confirms; null = none open. */
      checklists: {
        readiness_confirmed: stepChecklist('readiness_confirmed', project.standard, items),
        accepted: stepChecklist('accepted', project.standard, items),
      },
      template: template ? { id: template.id, name: template.name } : null,
      gates: view.gates,
      plannedInstallationDate: view.plannedInstallationDate,
      /** R8: when the planned date was agreed with the market; null = not agreed. */
      installationAgreedOn: project.installationAgreedOn,
      workingDaysToInstallation: view.workingDaysToInstallation,
      readinessAtRisk: view.readinessAtRisk,
    };
  },
});
