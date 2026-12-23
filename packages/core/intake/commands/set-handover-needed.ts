// intake.handover.setNeeded — D-71: a director or the sponsor switches the whole handover off for one client's market,
// or on again. SOP-DEL-01 §3 asks for a Full package in a rollout and a new country, so switching it off is a named
// exception: a person only, with a reason. Cards already written stay as they are.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { intakePermissions } from '../permissions.ts';
import { archiveHandoverOff, handoverOffFor, hasStoreIn, insertHandoverOff } from '../repository.ts';

export const setHandoverNeeded = defineCommand({
  name: 'intake.handover.setNeeded',
  permission: intakePermissions.setHandoverNeeded,
  input: z.object({
    clientId: z.uuid(),
    countryCode: z.string().regex(/^[A-Z]{2}$/),
    needed: z.boolean(),
    reason: z.string().trim().min(1).max(500),
  }),
  describe: (i) =>
    `Switch the handover ${i.needed ? 'on' : 'off'} for client ${i.clientId} in ${i.countryCode}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden(
        'intake.handover.setNeeded (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    if (!(await hasStoreIn(ctx.tx, i.clientId, i.countryCode)))
      throw new NotFound('market', `${i.clientId} ${i.countryCode}`);
    const off = await handoverOffFor(ctx.tx, i.clientId, i.countryCode);
    if ((off === undefined) === i.needed)
      throw new Conflict(`the handover is already ${i.needed ? 'on' : 'off'} for this market`);
    const id = off?.id ?? ctx.newId();
    if (off) await archiveHandoverOff(ctx.tx, off.id, ctx.now);
    else {
      const row = { clientId: i.clientId, countryCode: i.countryCode, reason: i.reason };
      if (!(await insertHandoverOff(ctx.tx, { id, ...row, setBy: ctx.actor.id, createdAt: ctx.now })))
        throw new Conflict('someone else changed this; reload');
    }
    ctx.emit('intake.handover.needed', { countryCode: i.countryCode, needed: i.needed }, i.clientId);
    return {
      result: { needed: i.needed },
      audit: {
        objectType: 'handover_off',
        objectId: id,
        clientId: i.clientId,
        before: { countryCode: i.countryCode, needed: !i.needed },
        after: { countryCode: i.countryCode, needed: i.needed, reason: i.reason },
      },
    };
  },
});
