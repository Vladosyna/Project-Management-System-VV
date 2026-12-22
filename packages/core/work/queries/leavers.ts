// work.leavers.read — D-34 C8, E13 AC3: the people flagged as leaving, for a director: when, who takes over, the handover
// note, and how much they still own (the same items work.owner.transfer moves).
import { z } from 'zod';
import { openCaseWorkOf } from '../../cases/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { activeLeavers, sitesOfPms, leaverWork } from '../repository.ts';

export const leavers = defineQuery({
  name: 'work.leavers.read',
  permission: workPermissions.leavers,
  input: z.object({}),
  handle: async (ctx) => {
    const flagged = await activeLeavers(ctx.tx);
    const ids = flagged.map((l) => l.userId);
    const { actions } = await leaverWork(ctx.tx);
    const sites = await sitesOfPms(ctx.tx, ids);
    const caseWork = await openCaseWorkOf(ctx.tx, ids);
    return flagged.map((l) => {
      const cases = caseWork.filter((c) => c.ownerId === l.userId);
      return {
        ...l,
        owns: {
          actions: actions.filter((a) => a.ownerId === l.userId).length,
          sites: sites.filter((s) => s.pmId === l.userId).length,
          cases: cases.filter((c) => c.kind === 'case').length,
          workItems: cases.filter((c) => c.kind === 'workItem').length,
        },
      };
    });
  },
});
