// D-97: the copy leaves the server only when DingTalk gave the same bytes back. The core rules have their own tests.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fakeDingtalkDrive } from '../../adapters/dingtalk-drive/index.ts';
import { copyAlertRef, runFileCopiesJob } from '../file-copies.ts';

const bytes = (s: string) => new TextEncoder().encode(s);
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

async function setUp(names: string[]) {
  const fake = fakeDingtalkDrive();
  const due: { dentryId: string }[] = [];
  for (const name of names) {
    const { dentryId, version } = await fake.drive.upload('root', name, bytes(name), 'application/pdf');
    due.push({
      ...{ fileId: `file-${name}`, siteId: 's1', name, objectKey: `eu/${name}`, sha256: sha(name) },
      ...{ sizeBytes: name.length, dentryId, dentryVersion: version, usedAt: null, removed: false },
    });
  }
  const calls: { name: string; input: unknown }[] = [];
  const discarded: string[] = [];
  const kernel = {
    read: () => Promise.resolve(due),
    execute: (cmd: { name: string }, _actor: unknown, input: unknown) => {
      calls.push({ name: cmd.name, input });
      return Promise.resolve({});
    },
  } as unknown as Parameters<typeof runFileCopiesJob>[0];
  const store = { discard: (key: string) => Promise.resolve(void discarded.push(key)) };
  return { ...fake, due, calls, discarded, run: () => runFileCopiesJob(kernel, fake.drive, store, 30) };
}

describe('cached copies job (D-97)', () => {
  it('removes a copy with the hash that came back; keeps one that was changed there', async () => {
    const s = await setUp(['plan', 'photo']);
    await s.drive.upload('root', 'photo', bytes('newer photo'), 'image/png');
    expect(await s.run()).toEqual({ due: 2, removed: 1, kept: 1, errors: 0 });
    expect(s.discarded).toEqual(['eu/plan']);
    expect(s.calls.map((c) => c.input)).toEqual([
      { fileId: 'file-plan', event: 'removed', readBackSha256: sha('plan') },
      { fileId: 'file-photo', event: 'checked', state: 'changed' },
    ]);
  });

  it('keeps a copy whose file is gone from DingTalk and tells the PM', async () => {
    const s = await setUp(['plan']);
    s.nodes.delete(s.due[0]?.dentryId ?? '');
    expect(await s.run()).toMatchObject({ removed: 0, kept: 1 });
    expect(s.discarded).toEqual([]);
    expect(s.calls[1]).toMatchObject({
      name: 'work.alert.raise',
      input: { alerts: [{ siteId: 's1', ref: copyAlertRef('file-plan', 'gone'), level: 'P2' }] },
    });
  });

  it('removes nothing when DingTalk does not let OCS read, and stops asking', async () => {
    const s = await setUp(['a', 'b', 'c', 'd']);
    let asked = 0;
    s.drive.state = () => {
      asked++;
      return Promise.reject(new Error('DingTalk storage HTTP 403'));
    };
    expect(await s.run()).toEqual({ due: 4, removed: 0, kept: 0, errors: 3 });
    expect([asked, s.discarded, s.calls]).toEqual([3, [], []]);
  });
});
