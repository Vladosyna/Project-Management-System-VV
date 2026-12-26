// lifecycle.siteLifecycle.read — E3: a project's steps, its gates (passed / current / not started), the planned
// installation date and R9 readiness, for the Lifecycle tab and the overview stage.
import { z } from 'zod';
import { linkedCameras } from '../../devices/index.ts';
import { siteDataProgress } from '../../forms/index.ts';
import { isHandoverOff } from '../../intake/index.ts';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { asChecklist, goNoGoChecklist } from '../open-readiness.ts';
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
      cameras: (await linkedCameras(ctx.tx, [project.id])).get(project.id),
      covered: gateCoverage((await commercialCoverage(ctx.tx)).get(project.id)),
    });
    const rows = await readinessItemsOf(ctx.tx, [project.id], { type: 'checklist_item' });
    const items = asChecklist(rows);
    return {
      stage: view.stage,
      steps,
      baseSteps: installationPlanRule.baseSteps,
      /** Base steps no later step needs. */
      optionalSteps: optionalSteps(await isHandoverOff(ctx.tx, project)),
      /** D-70: what the store's checklist says about each step the client confirms; null = none open. */
      checklists: {
        /** SOP-DEL-04 §3 step 4: the site data the client answered so far. */
        card_complete: await siteDataProgress(ctx.tx, project),
        readiness_confirmed: stepChecklist('readiness_confirmed', project.standard, items),
        /** R36: open items hold the go/no-go back unless a PM or director gives a reason. */
        go_no_go: goNoGoChecklist(project, rows, ctx.now),
        accepted: stepChecklist('accepted', project.standard, items),
      },
      template: template ? { id: template.id, name: template.name } : null,
      gates: view.gates,
      plannedInstallationDate: view.plannedInstallationDate,
      /** R8: when the planned date was agreed with the market; null = not agreed. */
      installationAgreedOn: project.installationAgreedOn,
      workingDaysToInstallation: view.workingDaysToInstallation,
      camerasToRecord: view.camerasToRecord,
      readinessAtRisk: view.readinessAtRisk,
    };
  },
});
