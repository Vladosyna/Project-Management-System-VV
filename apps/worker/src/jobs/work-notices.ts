// Work notices (E9 AC1–AC2): a new action or alert for a staff owner with a DingTalk link becomes one DingTalk work
// notice with a link back to OCS. Driven by the outbox event `work.action.created` (actions and alerts alike).
// Staff only: only staff can be linked, and the adapter refuses anything but staff ids and the OCS origin. Nothing goes
// to clients or partners (CLAUDE.md §3 rule 4). The notice holds the action title and due date only — no client
// personal data (rule 7). Both languages in one notice: staff read EN or 中文.
import type { OutboxEvent, OutboxHandler } from '@ocs/core/runtime';
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { noticeFor } from '@ocs/core/notifications';
import type { DingtalkNotices } from '../adapters/dingtalk-notices/index.ts';

const worker = systemActor('notices');

const actionIdOf = (e: OutboxEvent): string | null => {
  const p = e.payload as { actionId?: unknown } | null;
  return typeof p?.actionId === 'string' ? p.actionId : null;
};

export function workNoticeHandlers(
  kernel: Pick<Kernel, 'read'>,
  notices: DingtalkNotices,
  ocsOrigin: string,
): Record<string, OutboxHandler> {
  return {
    'work.action.created': async (e) => {
      const actionId = actionIdOf(e);
      if (!actionId) return;
      // Not an HTTP response: a DingTalk work-notice payload to a staff id, checked by the adapter (staff ids, OCS
      // origin only, no e-mail addresses) — semgrep's express XSS rule matches the method name `send` only.
      // nosemgrep: ajinabraham.njsscan.xss.xss_node.express_xss
      const n = await kernel.read(noticeFor, worker, { actionId });
      if (!n) return; // owner not linked, or the action is already closed: nothing to send
      const head = n.kind === 'alert' ? 'OCS alert / 预警' : 'New action / 新行动项';
      const where = n.projectId ? `${n.projectId} · ` : '';
      const path = n.siteId ? `/sites/${encodeURIComponent(n.siteId)}/actions` : '/actions';
      await notices.send({
        staffUserIds: [n.dingtalkUserId],
        title: head,
        text: `${where}${n.title.slice(0, 300)}\n\nDue / 截止: ${n.due}`,
        url: `${ocsOrigin.replace(/\/$/, '')}${path}`,
      });
    },
  };
}
