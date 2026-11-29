// notifications permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const notificationsPermissions = {
  linkDingtalk: permission('notifications.dingtalk.link', {
    description:
      'Link a staff member to their DingTalk account for work notices, or end the link (E9 AC1). Staff only; one live link per DingTalk account; never deleted.',
    roles: ['admin', 'director'],
  }),
  dingtalkLinks: permission('notifications.dingtalkLinks.read', {
    description: 'Every active staff member and their DingTalk link, for the admin screen (E9 AC1).',
    roles: ['admin', 'director'],
  }),
  noticeFor: permission('notifications.noticeFor.read', {
    description:
      "The DingTalk work notice for a new action or alert (E9 AC1): the owner's DingTalk id, text and link. The notice worker only.",
    roles: ['system'],
  }),
  dueToday: permission('notifications.dueToday.read', {
    description:
      'Open actions due on a day, grouped by staff owner with a DingTalk link (E9 AC1, ETA due). The notice worker only.',
    roles: ['system'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};
