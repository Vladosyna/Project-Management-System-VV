// ETA-due digest (E9 AC1): once a day, each staff owner with a DingTalk link gets one work notice that lists their
// open actions due that day, with a link to their actions in OCS. Staff only, through the same adapter as work notices;
// nothing goes to clients or partners (CLAUDE.md §3 rule 4). Titles and project codes only — no client personal data
// (rule 7). The job runs hourly and acts only in the configured UTC hour, once per day per worker process.
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { dueToday } from '@ocs/core/notifications';
import type { DingtalkNotices } from '../adapters/dingtalk-notices/index.ts';

const worker = systemActor('notices');
const MAX_ITEMS = 20;

export interface DueDigestRun {
  readonly day: string | null;
  readonly owners: number;
  readonly failed: number;
}

export function dueDigestJob(
  kernel: Pick<Kernel, 'read'>,
  notices: DingtalkNotices,
  ocsOrigin: string,
  utcHour: number,
) {
  let lastDay: string | null = null;
  return async (now = new Date()): Promise<DueDigestRun> => {
    const day = now.toISOString().slice(0, 10);
    if (now.getUTCHours() !== utcHour || lastDay === day) return { day: null, owners: 0, failed: 0 };
    lastDay = day;
    const digests = await kernel.read(dueToday, worker, { day });
    let failed = 0;
    for (const d of digests) {
      const lines = d.items
        .slice(0, MAX_ITEMS)
        .map((i) => `- ${i.projectId ? `${i.projectId} · ` : ''}${i.title.slice(0, 200)}`);
      if (d.items.length > MAX_ITEMS) lines.push(`… +${String(d.items.length - MAX_ITEMS)}`);
      try {
        // Not an HTTP response: a DingTalk work-notice payload to a staff id, checked by the adapter.
        // nosemgrep: ajinabraham.njsscan.xss.xss_node.express_xss
        await notices.send({
          staffUserIds: [d.dingtalkUserId],
          title: `Due today / 今日到期: ${String(d.items.length)}`,
          text: lines.join('\n'),
          url: `${ocsOrigin.replace(/\/$/, '')}/actions`,
        });
      } catch {
        failed += 1; // one owner's failure must not stop the others; the count is logged by the caller
      }
    }
    return { day, owners: digests.length, failed };
  };
}
