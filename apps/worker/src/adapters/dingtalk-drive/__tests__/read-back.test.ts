// D-97: OCS reads a file back from DingTalk before it may ever drop its own copy.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createDingtalkDrive } from '../client.ts';
import { fakeDingtalkDrive } from '../fake.ts';
import { readBack } from '../read-back.ts';

const bytes = (s: string) => new TextEncoder().encode(s);
const card = (data: Uint8Array, version = '1') => ({
  version,
  sizeBytes: data.byteLength,
  sha256: createHash('sha256').update(data).digest('hex'),
});
const plan = bytes('floor plan');

describe('reading a file back (D-97)', () => {
  it('says same, changed, damaged or gone', async () => {
    const { drive, nodes } = fakeDingtalkDrive();
    const { dentryId } = await drive.upload('root', 'plan.pdf', plan, 'application/pdf');
    expect(await readBack(drive, dentryId, card(plan))).toMatchObject({
      state: 'same',
      sha256: card(plan).sha256,
    });
    expect(await readBack(drive, dentryId, card(bytes('other plan')))).toEqual({ state: 'damaged' });
    expect(await readBack(drive, dentryId, card(bytes('longer than the plan')))).toEqual({
      state: 'damaged',
    });
    await drive.upload('root', 'plan.pdf', bytes('new plan'), 'application/pdf');
    expect(await readBack(drive, dentryId, card(plan))).toEqual({ state: 'changed', version: '2' });
    nodes.delete(dentryId);
    expect(await readBack(drive, dentryId, card(plan))).toEqual({ state: 'gone' });
  });
});

const config = {
  appKey: 'k',
  appSecret: 's',
  spaceId: 'space-1',
  archiveFolderName: '3-Archive',
  operatorUnionId: 'bot-union',
};
const dentry = (over: object = {}) => ({
  status: 200,
  body: { dentry: { id: '7', name: 'plan.pdf', type: 'FILE', version: 1, size: 10, ...over } },
});

/** A scripted DingTalk: the token, then the given answers; the signed address gives `parts`. */
function client(answers: { status: number; body?: unknown }[], parts: Uint8Array[] = [], signed = 200) {
  const queue = [{ status: 200, body: { accessToken: 'tok', expireIn: 7200 } }, ...answers];
  const calls: { url: string; body?: string }[] = [];
  const gets: { url: string; headers: Record<string, string> }[] = [];
  const drive = createDingtalkDrive(config, {
    now: () => 0,
    fetch: (url, init) => {
      calls.push({ url, ...(init.body ? { body: init.body } : {}) });
      const next = queue.shift();
      if (!next) throw new Error('no more scripted responses');
      return Promise.resolve({ status: next.status, json: () => Promise.resolve(next.body) });
    },
    get: (url, init) => {
      gets.push({ url, headers: init.headers });
      return Promise.resolve({ status: signed, body: ReadableStream.from(parts) });
    },
  });
  return { drive, calls, gets };
}
const info = (url = 'https://download.test/x') => ({
  status: 200,
  body: { headerSignatureInfo: { resourceUrls: [url], headers: { h: 'v' } } },
});

describe('DingTalk Drive client, reading (D-97)', () => {
  it('asks for the state as the service account, then reads that version from the signed address', async () => {
    const c = client([dentry(), info()], [plan.slice(0, 4), plan.slice(4)]);
    expect(await readBack(c.drive, '7', card(plan))).toMatchObject({
      state: 'same',
      sha256: card(plan).sha256,
    });
    expect(c.calls[1]?.url).toMatch(/spaces\/space-1\/dentries\/7\/query\?unionId=bot-union$/);
    expect(c.calls[2]?.url).toMatch(/dentries\/7\/downloadInfos\/query\?unionId=bot-union$/);
    expect(JSON.parse(c.calls[2]?.body ?? '{}')).toMatchObject({ option: { version: 1 } });
    // Only the signed headers: the app token never goes to the storage address.
    expect(c.gets).toEqual([{ url: 'https://download.test/x', headers: { h: 'v' } }]);
  });

  it('takes a file not found or in the recycle bin as gone, but no right to read as an error', async () => {
    expect(await client([{ status: 404 }]).drive.state('7')).toBeUndefined();
    expect(await client([dentry({ status: 'RECYCLED' })]).drive.state('7')).toBeUndefined();
    await expect(readBack(client([{ status: 403 }]).drive, '7', card(plan))).rejects.toThrow('HTTP 403');
  });

  it('refuses a file larger than expected, an address without https and a failed download', async () => {
    await expect(client([info()], [plan, plan]).drive.download('7', '1', 10)).rejects.toThrow('larger');
    await expect(client([info('http://download.test/x')]).drive.download('7', '1', 10)).rejects.toThrow();
    await expect(client([info()], [], 500).drive.download('7', '1', 10)).rejects.toThrow('HTTP 500');
  });
});
