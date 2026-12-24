// cases.mail.link — E7 AC3 (case-rules "Mail in"): a person puts a letter into a case; letters of the same thread that
// still wait in the inbox go with it, and later ones follow by themselves. A letter in the wrong case is moved the same way.
// An AI agent may not decide this.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { caseById, decideLetters, inboxOfThread, lockLetter } from '../repository.ts';
import { casesPermissions } from '../permissions.ts';

export const linkMail = defineCommand({
  name: 'cases.mail.link',
  permission: casesPermissions.linkMail,
  input: z.object({ mailId: z.uuid(), caseId: z.uuid() }),
  describe: (i) => `Put letter ${i.mailId} into case ${i.caseId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('cases.mail.link (a person decides)');
    const letter = await lockLetter(ctx.tx, i.mailId);
    if (!letter) throw new NotFound('case_mail', i.mailId);
    const c = await caseById(ctx.tx, i.caseId);
    if (!c) throw new NotFound('case', i.caseId);
    if (letter.caseId === c.id) throw new RuleViolation('E7 AC3', 'the letter is in this case already');
    const waiting = await inboxOfThread(ctx.tx, letter.threadId);
    const ids = [...new Set([letter.id, ...waiting.map((w) => w.id)])];
    await decideLetters(ctx.tx, ids, {
      ...{ state: 'linked', clientId: c.clientId, caseId: c.id },
      ...{ decidedBy: ctx.actor.id, decidedAt: ctx.now, dismissReason: null },
    });
    ctx.emit('cases.mail.linked', { caseId: c.id, letters: ids.length }, c.clientId);
    return {
      result: { linked: ids.length },
      audit: {
        objectType: 'case_mail',
        objectId: letter.id,
        clientId: c.clientId,
        before: { state: letter.state, caseId: letter.caseId },
        after: { state: 'linked', caseId: c.id, letters: ids },
      },
    };
  },
});
