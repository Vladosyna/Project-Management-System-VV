// notifications — Staff notifications in DingTalk: link a staff member to their DingTalk identity and send work notices (E9)
// Public API: other modules and apps may import only what this file exports (02-architecture §2).
export { notificationsPermissions } from './permissions.ts';
export { linkDingtalk } from './commands/link-dingtalk.ts';
export { dingtalkLinks } from './queries/dingtalk-links.ts';
export { noticeFor } from './queries/notice-for.ts';
export { dueToday } from './queries/due-today.ts';
