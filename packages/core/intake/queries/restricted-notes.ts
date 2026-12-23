// intake.restrictedNotes.read — E2 AC7, D-28: a project's restricted notes, newest first, for its four readers only.
import { z } from 'zod';
import { defineQuery, Forbidden } from '../../kernel/index.ts';
import { intakePermissions } from '../permissions.ts';
import { mayReadRestricted, restrictedNotesOf } from '../repository.ts';

export const restrictedNotes = defineQuery({
  name: 'intake.restrictedNotes.read',
  permission: intakePermissions.restrictedNotes,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) => {
    if (!(await mayReadRestricted(ctx.tx, i.siteId)))
      throw new Forbidden(
        'restricted notes: the Sales owner, the PM, the Delivery Director, the sponsor (D-28)',
      );
    return restrictedNotesOf(ctx.tx, i.siteId);
  },
});
