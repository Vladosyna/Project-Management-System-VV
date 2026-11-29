// lifecycle.installation.agree — R8 (domain/rules.md §8, D-44 (4)): record that the planned installation date is agreed
// with the market, on today's date. Only a planned date can be agreed; a new planned date clears the agreement
// (lifecycle.installation.plan). Agreeing again keeps the first date of agreement.
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { lockActiveSite, setInstallationAgreed } from '../repository.ts';
import { agreedDateRule } from '../rules/agreed-date.config.ts';

export const agreeInstallation = defineCommand({
  name: 'lifecycle.installation.agree',
  permission: lifecyclePermissions.agreeInstallation,
  input: z.object({ siteId: z.uuid() }),
  describe: (i) => `Record that the installation date of site ${i.siteId} is agreed with the market`,
  handle: async (ctx, i) => {
    const project = await lockActiveSite(ctx.tx, i.siteId);
    if (!project) throw new NotFound('site', i.siteId);
    const date = project.plannedInstallationDate;
    if (!date) throw new RuleViolation(agreedDateRule.cite, 'plan the installation date first');
    const agreedOn = project.installationAgreedOn ?? ctx.now.toISOString().slice(0, 10);
    await setInstallationAgreed(ctx.tx, project.id, agreedOn);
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
