// lifecycle.installation.agree — R8 (domain/rules.md §8, D-44 (4)): record that the planned installation date is agreed
// with the market, on the date given (e.g. agreed by e-mail last week; never in the future), else today. Only a planned
// date can be agreed; a new planned date clears the agreement (lifecycle.installation.plan). Agreeing again keeps the
// first date; another date is refused with what to do (review of PR 230).
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { lockActiveSite, reviseSchedule, setInstallationAgreed } from '../repository.ts';
import { agreedDateRule } from '../rules/agreed-date.config.ts';

export const agreeInstallation = defineCommand({
  name: 'lifecycle.installation.agree',
  permission: lifecyclePermissions.agreeInstallation,
  input: z.object({ siteId: z.uuid(), agreedOn: z.iso.date().optional() }),
  describe: (i) => `Record that the installation date of site ${i.siteId} is agreed with the market`,
  handle: async (ctx, i) => {
    const project = await lockActiveSite(ctx.tx, i.siteId);
    if (!project) throw new NotFound('site', i.siteId);
    const date = project.plannedInstallationDate;
    if (!date) throw new RuleViolation(agreedDateRule.cite, 'plan the installation date first');
    const today = ctx.now.toISOString().slice(0, 10);
    if (i.agreedOn && i.agreedOn > today)
      throw new RuleViolation(agreedDateRule.cite, 'the date of agreement cannot be in the future');
    const agreed = project.installationAgreedOn;
    if (agreed && i.agreedOn && i.agreedOn !== agreed)
      throw new RuleViolation(
        agreedDateRule.cite,
        `already agreed on ${agreed}; change the planned date to agree it again`,
      );
    const agreedOn = agreed ?? i.agreedOn ?? today;
    await setInstallationAgreed(ctx.tx, project.id, agreedOn);
    if (!agreed) await reviseSchedule(ctx.tx, project.id, ctx.newId());
    ctx.emit('lifecycle.installation.agreed', { siteId: project.id, date, agreedOn }, project.clientId);
    return {
      result: { agreedOn, date },
      audit: {
        objectType: 'site',
        objectId: project.id,
        clientId: project.clientId,
        before: { installationAgreedOn: project.installationAgreedOn },
        after: { installationAgreedOn: agreedOn, plannedInstallationDate: date },
      },
    };
  },
});
