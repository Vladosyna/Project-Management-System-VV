// cases.mail.dismiss — E7 AC3: a person says that a letter of the inbox is not about a case, and why. It stays on record
// and may still be put into a case later. An AI agent may not decide this.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { decideLetters, lockLetter } from '../repository.ts';
import { casesPermissions } from '../permissions.ts';

export const dismissMail = defineCommand({
  name: 'cases.mail.dismiss',
  permission: casesPermissions.dismissMail,
  input: z.object({ mailId: z.uuid(), reason: z.string().trim().min(1).max(500) }),
  describe: (i) => `Letter ${i.mailId} is not about a case`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('cases.mail.dismiss (a person decides)');
    const letter = await lockLetter(ctx.tx, i.mailId);
    if (!letter) throw new NotFound('case_mail', i.mailId);
    if (letter.state !== 'inbox') throw new RuleViolation('E7 AC3', 'the letter is not in the inbox');
    const to = {
      ...{ state: 'dismissed' as const, clientId: null, caseId: null },
      ...{ decidedBy: ctx.actor.id, decidedAt: ctx.now, dismissReason: i.reason },
    };
    await decideLetters(ctx.tx, [letter.id], to);
    return {
      result: { id: letter.id },
      audit: {
        objectType: 'case_mail',
        objectId: letter.id,
        clientId: null,
        before: { state: 'inbox' },
        after: { state: 'dismissed', reason: i.reason },
      },
    };
  },
});
