// E7 AC3 "action": a letter of the inbox becomes a task of a store (work.action.create, with the letter as its source), and
// then leaves the list (cases.mail.dismiss). Both commands ask their own permission; the letter is looked up first, so one
// that somebody has sorted meanwhile makes no task.
import { dismissMail, mailInbox } from '@ocs/core/cases';
import { type Kernel, RuleViolation } from '@ocs/core/kernel';
import { createAction } from '@ocs/core/work';
import type { Actor } from '@ocs/contracts';

export async function letterToAction(
  kernel: Pick<Kernel, 'execute' | 'read'>,
  actor: Actor,
  mailId: string,
  body: Record<string, unknown>,
) {
  const letter = (await kernel.read(mailInbox, actor, { limit: 200 })).find((m) => m.id === mailId);
  if (!letter) throw new RuleViolation('E7 AC3', 'the letter is not in the inbox');
  const ref = `${letter.fromAddress}, ${letter.sentAt.toISOString().slice(0, 10)}: ${letter.subject}`.slice(
    0,
    500,
  );
  const { siteId, title, owner, due } = body;
  const input = { siteId, title, owner, due, source: { kind: 'mail', ref } };
  const action = await kernel.execute(createAction, actor, input, 'web');
  await kernel.execute(dismissMail, actor, { mailId, reason: `Task: ${String(title)}` }, 'web');
  return action;
}
