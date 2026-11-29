// ETA-due digest: one notice per linked owner, only in the configured UTC hour and once per day.
import { describe, expect, it } from 'vitest';
import { fakeDingtalkNotices } from '../../adapters/dingtalk-notices/index.ts';
import { dueDigestJob } from '../due-digest.ts';

const ORIGIN = 'https://ocs.example.test';
const digest = [
  {
    dingtalkUserId: 'staff01',
    items: [
      { actionId: 'a1', title: 'Check the switch', projectId: 'CLIENTA-ES-MAD-001' },
      { actionId: 'a2', title: 'Order spare', projectId: null },
    ],
  },
];
const kernelWith = (result: unknown) => ({ read: () => Promise.resolve(result) }) as never;

describe('ETA-due digest (E9)', () => {
  it('sends one EN/中文 digest per owner in the digest hour', async () => {
    const notices = fakeDingtalkNotices(ORIGIN);
    const run = dueDigestJob(kernelWith(digest), notices, ORIGIN, 0);
    expect(await run(new Date('2026-12-03T00:05:00Z'))).toEqual({ day: '2026-12-03', owners: 1, failed: 0 });
    expect(notices.sent).toEqual([
      {
        staffUserIds: ['staff01'],
        title: 'Due today / 今日到期: 2',
        text: '- CLIENTA-ES-MAD-001 · Check the switch\n- Order spare',
        url: `${ORIGIN}/actions`,
      },
    ]);
  });

  it('does nothing outside the hour or a second time the same day', async () => {
    const notices = fakeDingtalkNotices(ORIGIN);
    const run = dueDigestJob(kernelWith(digest), notices, ORIGIN, 0);
    expect((await run(new Date('2026-12-03T09:00:00Z'))).day).toBeNull();
    await run(new Date('2026-12-03T00:05:00Z'));
    expect((await run(new Date('2026-12-03T00:50:00Z'))).day).toBeNull();
    expect(notices.sent).toHaveLength(1);
  });
});
