// Work notices: one notice per new action/alert for a linked owner, with the OCS link; nothing when not linked.
import { describe, expect, it } from 'vitest';
import { fakeDingtalkNotices } from '../../adapters/dingtalk-notices/index.ts';
import { workNoticeHandlers } from '../work-notices.ts';

const ORIGIN = 'https://ocs.example.test';
const event = (actionId: unknown) => ({
  id: 'e1',
  eventType: 'work.action.created',
  payload: { actionId },
  clientId: null,
  attempts: 0,
});
const kernelWith = (result: unknown) => ({ read: () => Promise.resolve(result) }) as never;

describe('work notices (E9)', () => {
  it('sends one EN/中文 notice with the project and a link to its actions', async () => {
    const notices = fakeDingtalkNotices(ORIGIN);
    const h = workNoticeHandlers(
      kernelWith({
        dingtalkUserIds: ['staff01'],
        kind: 'alert',
        title: 'Device offline',
        due: '2026-12-03',
        projectId: 'CLIENTA-ES-MAD-001',
        siteId: 'site-1',
      }),
      notices,
      ORIGIN,
    );
    await h['work.action.created']?.(event('a1'));
    expect(notices.sent).toEqual([
      {
        staffUserIds: ['staff01'],
        title: 'OCS alert / 预警',
        text: 'CLIENTA-ES-MAD-001 · Device offline\n\nDue / 截止: 2026-12-03',
        url: `${ORIGIN}/sites/site-1/actions`,
      },
    ]);
  });

  it('sends nothing when the owner is not linked or the payload has no action', async () => {
    const notices = fakeDingtalkNotices(ORIGIN);
    const h = workNoticeHandlers(kernelWith(null), notices, ORIGIN);
    await h['work.action.created']?.(event('a1'));
    await h['work.action.created']?.(event(42));
    expect(notices.sent).toEqual([]);
  });
});
