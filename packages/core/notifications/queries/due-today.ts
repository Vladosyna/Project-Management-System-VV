// notifications.dueToday.read — E9 AC1 ("ETA due"): for one day, the open actions due that day grouped by owner, for
// owners who are staff with a live DingTalk link. The notice worker sends each owner one morning digest. System only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { notificationsPermissions } from '../permissions.ts';
import { dueOnWithLinks } from '../repository.ts';

export interface DueDigest {
  readonly dingtalkUserId: string;
  readonly items: readonly {
    readonly actionId: string;
    readonly title: string;
    readonly projectId: string | null;
  }[];
}

export const dueToday = defineQuery({
  name: 'notifications.dueToday.read',
  permission: notificationsPermissions.dueToday,
  input: z.object({ day: z.iso.date() }),
  handle: async (ctx, i): Promise<DueDigest[]> => {
    const byOwner = new Map<string, DueDigest['items'][number][]>();
    for (const r of await dueOnWithLinks(ctx.tx, i.day)) {
      const list = byOwner.get(r.dingtalkUserId) ?? [];
      list.push({ actionId: r.actionId, title: r.title, projectId: r.projectId });
      byOwner.set(r.dingtalkUserId, list);
    }
    return [...byOwner].map(([dingtalkUserId, items]) => ({ dingtalkUserId, items }));
  },
});
