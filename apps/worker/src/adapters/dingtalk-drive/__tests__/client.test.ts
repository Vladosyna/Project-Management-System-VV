// Real DingTalk Drive client against a scripted DingTalk: operator unionId on every call, paging, three-step upload
// (upload info → signed PUT → commit with OVERWRITE), errors, and no delete/move/permission path. Test values only.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createDingtalkDrive } from '../client.ts';

const config = {
  appKey: 'k',
  appSecret: 's',
  spaceId: 'space-1',
  archiveFolderName: '3-Archive',
  operatorUnionId: 'bot-union',
};
interface Call {
  url: string;
  method: string;
  body?: string;
}

function scripted(responses: { status: number; body?: unknown }[]) {
  const calls: Call[] = [];
  const fetch = (url: string, init: { method: string; body?: string }) => {
    calls.push({ url, method: init.method, ...(init.body ? { body: init.body } : {}) });
    const next = responses.shift();
    if (!next) throw new Error('no more scripted responses');
    return Promise.resolve({ status: next.status, json: () => Promise.resolve(next.body) });
  };
  return { fetch, calls };
}
const token = { status: 200, body: { accessToken: 'tok', expireIn: 7200 } };

describe('DingTalk Drive client', () => {
  it('lists every page of a folder as the service account', async () => {
    const s = scripted([
      token,
      {
        status: 200,
        body: { dentries: [{ id: '1', name: '00 Contract', type: 'FOLDER' }], nextToken: 'p2' },
      },
      { status: 200, body: { dentries: [{ id: '2', name: 'a.pdf', type: 'FILE' }] } },
    ]);
    const drive = createDingtalkDrive(config, { fetch: s.fetch, now: () => 0 });
    expect(await drive.list('folder-root')).toEqual([
      { id: '1', name: '00 Contract', type: 'folder' },
      { id: '2', name: 'a.pdf', type: 'file' },
    ]);
    expect(s.calls[1]?.url).toContain('/v1.0/storage/spaces/space-1/dentries?parentId=folder-root');
    expect(s.calls[1]?.url).toContain('unionId=bot-union');
    expect(s.calls[2]?.url).toContain('nextToken=p2');
  });

  it('finds the archive folder by name at the space root (v1.0 id, not the v2.0 uuid) and caches it', async () => {
    const s = scripted([
      token,
      { status: 200, body: { dentries: [{ id: '5', name: 'Other', type: 'FOLDER' }], nextToken: 'p2' } },
      { status: 200, body: { dentries: [{ id: '42', name: '3-Archive', type: 'FOLDER' }] } },
    ]);
    const drive = createDingtalkDrive(config, { fetch: s.fetch, now: () => 0 });
    expect(await drive.root()).toBe('42');
    expect(await drive.root()).toBe('42');
    expect(s.calls[1]?.url).toContain('parentId=0');
    expect(s.calls).toHaveLength(3);
    const empty = scripted([token, { status: 200, body: { dentries: [] } }]);
    await expect(createDingtalkDrive(config, { fetch: empty.fetch, now: () => 0 }).root()).rejects.toThrow(
      'archive',
    );
  });

  it('creates a folder idempotently (existing folder is returned, not renamed)', async () => {
    const s = scripted([token, { status: 200, body: { dentry: { id: '9', name: 'L03', type: 'FOLDER' } } }]);
    const drive = createDingtalkDrive(config, { fetch: s.fetch, now: () => 0 });
    expect(await drive.createFolder('folder-root', 'L03')).toEqual({ id: '9', name: 'L03', type: 'folder' });
    expect(JSON.parse(s.calls[1]?.body ?? '{}')).toMatchObject({
      option: { conflictStrategy: 'RETURN_DENTRY_IF_EXISTS' },
    });
  });

  it('uploads in three steps and overwrites by name (new version, no duplicate)', async () => {
    const s = scripted([
      token,
      {
        status: 200,
        body: {
          uploadKey: 'uk',
          headerSignatureInfo: { resourceUrls: ['https://upload.test/x'], headers: { h: 'v' } },
        },
      },
      {
        status: 200,
        body: { dentry: { id: '77', name: 'a.pdf', type: 'FILE', version: 2, uuid: 'uuid-77' } },
      },
    ]);
    const puts: { url: string; headers: Record<string, string>; size: number }[] = [];
    const put = (url: string, init: { headers: Record<string, string>; body: Uint8Array }) => {
      puts.push({ url, headers: init.headers, size: init.body.byteLength });
      return Promise.resolve({ status: 200 });
    };
    const drive = createDingtalkDrive(config, { fetch: s.fetch, put, now: () => 0 });
    const r = await drive.upload('folder-root', 'a.pdf', new Uint8Array([1, 2, 3]), 'application/pdf');
    expect(r).toEqual({ dentryId: '77', version: '2', url: 'https://alidocs.dingtalk.com/i/nodes/uuid-77' });
    expect(puts).toEqual([
      { url: 'https://upload.test/x', headers: { h: 'v', 'content-type': 'application/pdf' }, size: 3 },
    ]);
    expect(JSON.parse(s.calls[2]?.body ?? '{}')).toMatchObject({
      uploadKey: 'uk',
      parentId: 'folder-root',
      option: { size: 3, conflictStrategy: 'OVERWRITE' },
    });
  });

  it('fails loudly on a DingTalk or signed-upload error', async () => {
    const s = scripted([token, { status: 403 }]);
    const drive = createDingtalkDrive(config, { fetch: s.fetch, now: () => 0 });
    await expect(drive.list('folder-root')).rejects.toThrow('HTTP 403');
    const s2 = scripted([
      token,
      {
        status: 200,
        body: { uploadKey: 'uk', headerSignatureInfo: { resourceUrls: ['https://upload.test/x'] } },
      },
    ]);
    const failingPut = () => Promise.resolve({ status: 500 });
    const drive2 = createDingtalkDrive(config, { fetch: s2.fetch, put: failingPut, now: () => 0 });
    await expect(drive2.upload('f', 'a.pdf', new Uint8Array([1]), 'application/pdf')).rejects.toThrow(
      'signed upload',
    );
  });

  it('has no delete, move, permission or recycle-bin call (CLAUDE.md rule 10)', () => {
    const src = readFileSync(new URL('../client.ts', import.meta.url), 'utf8');
    const code = src.replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/DELETE|\/move|permission|recycle/i);
  });
});
