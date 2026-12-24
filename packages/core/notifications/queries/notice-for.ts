// notifications.noticeFor.read — E9 AC1: the work notice for a new action or alert: the owner's DingTalk user id and
// the short text and link. Null when the owner has no live DingTalk link (then no notice is sent), or when the action
// is already done or withdrawn. Staff only by construction: only staff can be linked (notifications.dingtalk.link).
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { notificationsPermissions } from '../permissions.ts';
import { actionNoticeOf } from '../repository.ts';

export interface WorkNoticeData {
  /** The owner's, and those of the PMs beside the main one (D-89). */
  readonly dingtalkUserIds: readonly string[];
  readonly kind: 'alert' | 'action';
  readonly title: string;
  readonly due: string;
  readonly projectId: string | null;
  readonly siteId: string | null;
}

export const noticeFor = defineQuery({
  name: 'notifications.noticeFor.read',
  permission: notificationsPermissions.noticeFor,
  input: z.object({ actionId: z.uuid() }),
  handle: async (ctx, i): Promise<WorkNoticeData | null> => {
    const rows = await actionNoticeOf(ctx.tx, i.actionId);
    const r = rows[0];
    if (!r || (r.status !== 'open' && r.status !== 'in_progress')) return null;
    return {
      dingtalkUserIds: rows.map((x) => x.dingtalkUserId),
      kind: r.sourceKind === 'alert' ? 'alert' : 'action',
      title: r.title,
      due: r.due,
      projectId: r.projectId,
      siteId: r.siteId,
    };
  },
});
