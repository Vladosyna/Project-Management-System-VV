// E3, SOP-DEL-04 §1 and R8: tentative and confirmed use the same guarded site date.
// Blocked and unscheduled withdraw the active date; blocked keeps the original in the schedule.
import { isHandoverOff } from '../../intake/index.ts';
import { InstallationScheduleInput } from '@ocs/contracts';
import { Conflict, defineCommand, NotFound } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import {
  activeSteps,
  lockActiveSite,
  savedSchedule,
  saveSchedule,
  setInstallationAgreed,
  setPlannedInstallation,
} from '../repository.ts';
import { checkInstallationPlan } from '../rules/installation-plan.ts';

const input = InstallationScheduleInput.superRefine((entry, ctx) => {
  const { status, date, localTime, source, nextStep } = entry;
  if (
    (!date && (status === 'confirmed' || status === 'tentative' || localTime)) ||
    (status === 'unscheduled' && date)
  )
    ctx.addIssue({ code: 'custom', path: ['date'], message: 'Date does not match the schedule status' });
  if (status === 'confirmed' && !source)
    ctx.addIssue({ code: 'custom', path: ['source'], message: 'Market confirmation requires a source' });
  if (status === 'blocked' && !nextStep)
    ctx.addIssue({ code: 'custom', path: ['nextStep'], message: 'A blocked installation requires a reason' });
});

export const saveInstallationSchedule = defineCommand({
  name: 'lifecycle.installationSchedule.save',
  permission: lifecyclePermissions.saveInstallationSchedule,
  input,
  describe: (i) => `Save the installation schedule of site ${i.siteId}`,
  handle: async (ctx, { siteId, revision, ...entry }) => {
    const site = await lockActiveSite(ctx.tx, siteId);
    if (!site) throw new NotFound('site', siteId);
    const previous = await savedSchedule(ctx.tx, siteId);
    if ((previous?.revision ?? null) !== revision)
      throw new Conflict('The installation schedule has changed');

    const date = entry.status === 'confirmed' || entry.status === 'tentative' ? entry.date : null;
    if (date) {
      checkInstallationPlan({
        reached: (await activeSteps(ctx.tx, siteId)).map((step) => step.step),
        status: site.status,
        handoverOff: await isHandoverOff(ctx.tx, site),
      });
    }
    const changed = site.plannedInstallationDate !== date;
    const agreedOn =
      entry.status === 'confirmed'
        ? !changed && site.installationAgreedOn
          ? site.installationAgreedOn
          : ctx.now.toISOString().slice(0, 10)
        : null;
    if (changed || (site.installationAgreedOn && !agreedOn)) {
      await setPlannedInstallation(ctx.tx, siteId, date, true);
      if (changed && date) ctx.emit('lifecycle.installation.planned', { siteId, date }, site.clientId);
    }
    if (agreedOn && (changed || !site.installationAgreedOn)) {
      await setInstallationAgreed(ctx.tx, siteId, agreedOn);
      ctx.emit('lifecycle.installation.agreed', { siteId, date, agreedOn }, site.clientId);
    }

    const next = {
      ...entry,
      date:
        entry.status === 'blocked' ? (site.plannedInstallationDate ?? previous?.date ?? entry.date) : date,
      revision: ctx.newId(),
    };
    await saveSchedule(ctx.tx, siteId, site.clientId, next);
    return {
      result: { revision: next.revision },
      audit: {
        objectType: 'site',
        objectId: siteId,
        clientId: site.clientId,
        before: {
          schedule: previous ?? null,
          plannedInstallationDate: site.plannedInstallationDate,
          installationAgreedOn: site.installationAgreedOn,
        },
        after: { schedule: next, plannedInstallationDate: date, installationAgreedOn: agreedOn },
      },
    };
  },
});
