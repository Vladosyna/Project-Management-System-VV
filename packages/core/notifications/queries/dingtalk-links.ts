// notifications.dingtalkLinks.read — E9 AC1: every active staff member and their live DingTalk link (or none), for the
// admin screen that links them. Staff only (RLS on staff_dingtalk is internal-only).
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { notificationsPermissions } from '../permissions.ts';
import { staffWithLinks } from '../repository.ts';

export const dingtalkLinks = defineQuery({
  name: 'notifications.dingtalkLinks.read',
  permission: notificationsPermissions.dingtalkLinks,
  input: z.object({}),
  handle: async (ctx) =>
    (await staffWithLinks(ctx.tx)).map((r) => {
      const live = r.dingtalkUserId !== null && r.unlinkedAt === null;
      return {
        userId: r.userId,
        name: r.name,
        dingtalkUserId: live ? r.dingtalkUserId : null,
        unionId: live ? r.unionId : null,
        linkedOn: live && r.linkedAt ? r.linkedAt.toISOString().slice(0, 10) : null,
      };
    }),
});
