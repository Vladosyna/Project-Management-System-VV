// installers.crew.erasePassports — D-101: a passport number is kept for the visit only; the daily run takes it out a week
// after it. Names, phones and vehicles stay with the job. The audit keeps how many lists, never whose.
import { z } from 'zod';
import { addDays, localDateIn } from '../../calendar/index.ts';
import { defineCommand } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { eraseCrewPassports } from '../repository.ts';

/** Calendar days after the visit. */
export const passportKeptDays = 7;

export const erasePassports = defineCommand({
  name: 'installers.crew.erasePassports',
  permission: installersPermissions.erasePassports,
  input: z.object({}),
  describe: () => 'Erase the passport numbers of crews whose visit is over',
  handle: async (ctx) => {
    const before = addDays(localDateIn(ctx.now, 'UTC'), -passportKeptDays);
    const result = { before, lists: await eraseCrewPassports(ctx.tx, before) };
    return {
      result,
      audit: {
        ...{ objectType: 'installer_crew_run', objectId: ctx.newId(), clientId: null, before: null },
        after: result,
      },
    };
  },
});
