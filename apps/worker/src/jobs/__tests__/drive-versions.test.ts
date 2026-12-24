// D-97: a file changed in DingTalk is read and offered to core as the next version. The core rules have their own tests.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fakeDingtalkDrive } from '../../adapters/dingtalk-drive/index.ts';
import { runDriveVersionsJob } from '../drive-versions.ts';

const bytes = (s: string) => new TextEncoder().encode(s);

async function setUp(names: string[], taken = true) {
  const fake = fakeDingtalkDrive();
  const known: { dentryId: string }[] = [];
  for (const name of names) {
    const { dentryId, version } = await fake.drive.upload(
      'root',
      name,
      bytes('%PDF- one'),
      'application/pdf',
    );
    known.push({
      ...{ fileId: `file-${name}`, siteId: 's1', name, mimeType: 'application/pdf' },
      ...{ dentryId, dentryVersion: version },
    });
  }
  const calls: { name: string; input: Record<string, unknown> }[] = [];
  const kept = new Map<string, Uint8Array>();
  const kernel = {
    read: () => Promise.resolve(known),
    execute: (cmd: { name: string }, _actor: unknown, input: Record<string, unknown>) => {
      calls.push({ name: cmd.name, input });
      return Promise.resolve({ taken });
    },
  } as unknown as Parameters<typeof runDriveVersionsJob>[0];
  const store = {
    put: (key: string, data: Uint8Array) => Promise.resolve(void kept.set(key, data)),
    discard: (key: string) => Promise.resolve(void kept.delete(key)),
  };
  const change = (name: string, text: string) =>
    fake.drive.upload('root', name, bytes(text), 'application/pdf');
  return { ...fake, known, calls, kept, change, run: () => runDriveVersionsJob(kernel, fake.drive, store) };
}

describe('files changed in DingTalk (D-97)', () => {
  it('takes only the changed file, with the hash and type of its new bytes', async () => {
    const s = await setUp(['plan.pdf', 'photo.pdf']);
    await s.change('plan.pdf', '%PDF- two');
    expect(await s.run()).toEqual({ asked: 2, taken: 1, gone: 0, refused: 0, errors: 0 });
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0]).toMatchObject({
      name: 'files.version.take',
      input: {
        ...{ fileId: 'file-plan.pdf', dentryVersion: '2', mimeType: 'application/pdf', sizeBytes: 9 },
        sha256: createHash('sha256').update('%PDF- two').digest('hex'),
      },
    });
    expect([...s.kept.keys()]).toEqual([s.calls[0]?.input.objectKey]);
  });

  it('keeps no second copy when the bytes are the same', async () => {
    const s = await setUp(['plan.pdf'], false);
    await s.change('plan.pdf', '%PDF- one');
    expect(await s.run()).toMatchObject({ taken: 0, errors: 0 });
    expect(s.kept.size).toBe(0);
  });

  it('tells the PM about a file that is gone or became something OCS does not accept', async () => {
    const s = await setUp(['plan.pdf', 'photo.pdf']);
    s.nodes.delete(s.known[0]?.dentryId ?? '');
    await s.change('photo.pdf', 'MZ a program');
    expect(await s.run()).toMatchObject({ taken: 0, gone: 1, refused: 1 });
    expect(s.calls.map((c) => c.name)).toEqual(['work.alert.raise', 'work.alert.raise']);
    expect(s.kept.size).toBe(0);
  });

  it('changes nothing when DingTalk does not let OCS read, and stops asking', async () => {
    const s = await setUp(['a.pdf', 'b.pdf', 'c.pdf', 'd.pdf']);
    s.drive.state = () => Promise.reject(new Error('DingTalk storage HTTP 403'));
    expect(await s.run()).toMatchObject({ asked: 3, errors: 3, taken: 0 });
    expect(s.calls).toEqual([]);
  });
});
