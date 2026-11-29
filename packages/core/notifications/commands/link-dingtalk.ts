// notifications.dingtalk.link — E9 AC1: link a staff member to their DingTalk account (userId for work notices,
// unionId to map DingTalk actions back), or end the link. Staff only: clients and partners are never linked
// (CLAUDE.md §3 rule 4 — no notices to clients). One live link per DingTalk account; a link is ended, never deleted.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { notificationsPermissions } from '../permissions.ts';
import { activeUserKind, endLink, liveLinkOfDingtalkId, lockLink, upsertLink } from '../repository.ts';

const dingtalkId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export const linkDingtalk = defineCommand({
  name: 'notifications.dingtalk.link',
  permission: notificationsPermissions.linkDingtalk,
  input: z
    .object({
      action: z.enum(['link', 'unlink']),
      userId: z.uuid(),
      /** Required to link. */
      dingtalkUserId: dingtalkId.optional(),
      unionId: z.string().trim().min(1).max(100).optional(),
    })
    .refine((i) => i.action === 'unlink' || i.dingtalkUserId !== undefined, {
      path: ['dingtalkUserId'],
      message: 'required to link',
    }),
  describe: (i) =>
    i.action === 'link'
      ? `Link staff ${i.userId} to DingTalk ${i.dingtalkUserId ?? ''}`
      : `End the DingTalk link of staff ${i.userId}`,
  handle: async (ctx, i) => {
    const kind = await activeUserKind(ctx.tx, i.userId);
    if (!kind) throw new NotFound('user', i.userId);
    if (kind !== 'staff')
      throw new RuleViolation('CLAUDE.md §3 rule 4', 'only staff receive DingTalk work notices');
    const current = await lockLink(ctx.tx, i.userId);
    const before = current
      ? { dingtalkUserId: current.dingtalkUserId, unionId: current.unionId, unlinkedAt: current.unlinkedAt }
      : null;
    if (i.action === 'unlink') {
      if (!current || current.unlinkedAt) throw new NotFound('staff_dingtalk', i.userId);
      await endLink(ctx.tx, i.userId, ctx.now);
    } else {
      const dingtalkUserId = i.dingtalkUserId ?? '';
      if (await liveLinkOfDingtalkId(ctx.tx, dingtalkUserId, i.userId))
        throw new Conflict(`DingTalk account ${dingtalkUserId} is linked to another staff member`);
      await upsertLink(
        ctx.tx,
        {
          userId: i.userId,
          dingtalkUserId,
          unionId: i.unionId ?? null,
          linkedBy: ctx.actor.id,
          linkedAt: ctx.now,
        },
        current !== undefined,
      );
    }
    ctx.emit(`notifications.dingtalk.${i.action === 'link' ? 'linked' : 'unlinked'}`, { userId: i.userId });
    return {
      result: { userId: i.userId },
      audit: {
        objectType: 'staff_dingtalk',
        objectId: i.userId,
        clientId: null,
        before,
        after:
          i.action === 'link'
            ? { dingtalkUserId: i.dingtalkUserId ?? null, unionId: i.unionId ?? null }
            : { unlinkedAt: ctx.now.toISOString() },
      },
    };
  },
});
