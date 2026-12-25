// D-46 (1): an uploaded file goes to the object store under a key OCS makes, with its SHA-256 and size, and is recorded
// through files.file.store; a refused file leaves nothing behind in the store. Anonymised data only.
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Forbidden, openTestKernel, RuleViolation, systemActor, type TestKernel } from '@ocs/core/kernel';
import { createClient, createSite } from '@ocs/core/org';
import { copies, recordCopy, recordUpload, requestUpload, storedCopy, storeFile } from '@ocs/core/files';
import { addPicture, wikiPicture } from '@ocs/core/knowledge';
import { receiveFile, receiveWikiPicture, fileResponse } from '../files.ts';
import { fakeDingtalkDrive, localObjectStore } from '../../../worker/src/index.ts';

const pm = aStaffActor({ roles: ['pm'] });
const ocs = systemActor('file-copies');
let testDb: TestDatabase;
let t: TestKernel;
let dir: string;
let siteId: string;
const form = (name: string, type: string, text: string) => {
  const f = new FormData();
  f.set('file', new File([text], name, { type }));
  f.set('ownerType', 'commercial_record');
  f.set('sopFolder', '01');
  return f;
};
const filesIn = async (d: string): Promise<string[]> =>
  (await readdir(d, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => e.name);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, storeFile.permission, storedCopy.permission);
  t.grant(pm, addPicture.permission, wikiPicture.permission, requestUpload.permission);
  t.grant(ocs, recordUpload.permission, recordCopy.permission, copies.permission);
  dir = await mkdtemp(join(tmpdir(), 'ocs-files-'));
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  ({ id: siteId } = await t.kernel.execute(
    createSite,
    pm,
    {
      clientId: a.id,
      countryCode: 'ES',
      cityCode: 'MAD',
      cityName: 'Madrid',
      standard: 'S',
      name: 'Store 001',
    },
    'test',
  ));
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
  await rm(dir, { recursive: true, force: true });
});

describe('receiveFile (D-46)', () => {
  it('stores the bytes and records hash, size and type', async () => {
    const out = await receiveFile(
      t,
      localObjectStore(dir),
      pm,
      siteId,
      form('PO-1.pdf', 'application/pdf', 'PO one'),
    );
    expect(out.status).toBe(201);
    const sha = createHash('sha256').update('PO one').digest('hex');
    expect(
      await countRows(
        testDb.url,
        "stored_file WHERE sha256 = $1 AND size_bytes = 6 AND mime_type = 'application/pdf'",
        [sha],
      ),
    ).toBe(1);
    expect(await filesIn(dir)).toHaveLength(1);
  });

  it('hands the bytes back to a person who may see them: a photo is shown, the rest is downloaded', async () => {
    const store = localObjectStore(dir);
    const send = async (name: string, type: string) => {
      const { body } = await receiveFile(t, store, pm, siteId, form(name, type, `bytes of ${name}`));
      return fileResponse(t, store, pm, (body as { id: string }).id);
    };
    const photo = await send('Lager – 1.jpg', 'image/jpeg');
    expect(await photo.text()).toBe('bytes of Lager – 1.jpg');
    expect(photo.headers.get('content-type')).toBe('image/jpeg');
    expect(photo.headers.get('content-disposition')).toMatch(/^inline; filename\*=UTF-8''Lager%20/);
    const sheet = await send('plan.pdf', 'application/pdf');
    expect(sheet.headers.get('content-type')).toBe('application/octet-stream');
    expect(sheet.headers.get('content-disposition')).toMatch(/^attachment; /);
    expect(sheet.headers.get('x-content-type-options')).toBe('nosniff');
    const stranger = aStaffActor({ roles: ['rnd'] });
    await expect(fileResponse(t, store, stranger, randomUUID())).rejects.toBeInstanceOf(Forbidden);
  });

  it('a refused file leaves nothing in the store', async () => {
    await expect(
      receiveFile(t, localObjectStore(dir), pm, siteId, form('tool.exe', 'application/x-msdownload', 'MZ')),
    ).rejects.toBeInstanceOf(RuleViolation);
    expect(await filesIn(dir)).toHaveLength(3);
  });

  it('with a virus scanner set up, a file it finds infected is refused and nothing is stored (security review)', async () => {
    const before = (await filesIn(dir)).length;
    const scanner = {
      isClean: (data: Uint8Array) => Promise.resolve(!new TextDecoder().decode(data).includes('EICAR')),
    };
    const infected = form('x.pdf', 'application/pdf', 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE');
    const out = await receiveFile(t, localObjectStore(dir), pm, siteId, infected, scanner);
    expect(out).toEqual({ status: 422, body: { error: 'virus' } });
    expect(await filesIn(dir)).toHaveLength(before);
    const clean = await receiveFile(
      t,
      localObjectStore(dir),
      pm,
      siteId,
      form('y.pdf', 'application/pdf', 'ok'),
      scanner,
    );
    expect(clean.status).toBe(201);
  });

  it('asks for the file field', async () => {
    const f = new FormData();
    f.set('ownerType', 'commercial_record');
    expect((await receiveFile(t, localObjectStore(dir), pm, siteId, f)).status).toBe(400);
  });
});

describe('a file whose copy left the server (D-97)', () => {
  it('comes back from DingTalk when it is opened, and is kept again; never another file', async () => {
    const store = localObjectStore(dir);
    const { drive, nodes } = fakeDingtalkDrive();
    const { body } = await receiveFile(t, store, pm, siteId, form('plan.pdf', 'application/pdf', 'the plan'));
    const fileId = (body as { id: string }).id;
    const { uploadId } = await t.kernel.execute(requestUpload, pm, { fileId }, 'test');
    const data = new TextEncoder().encode('the plan');
    const up = await drive.upload('root', 'plan.pdf', data, 'application/pdf');
    const at = { dentryId: up.dentryId, dentryVersion: up.version, url: up.url };
    await t.kernel.execute(recordUpload, ocs, { uploadId, outcome: 'uploaded', ...at }, 'system');
    const copy = async () => (await t.kernel.read(copies, ocs, { fileId }))[0];
    const open = (from?: typeof drive) => fileResponse(t, store, pm, fileId, storedCopy, from);

    expect(await (await open()).text()).toBe('the plan');
    expect((await copy())?.usedAt).not.toBeNull();

    const readBackSha256 = createHash('sha256').update(data).digest('hex');
    await t.kernel.execute(recordCopy, ocs, { fileId, event: 'removed', readBackSha256 }, 'system');
    await store.discard((await copy())?.objectKey ?? '');
    expect((await open()).status).toBe(502); // DingTalk not set up here
    const node = nodes.get(up.dentryId);
    node?.versions.splice(0, 1, new TextEncoder().encode('no plan!'));
    expect((await open(drive)).status).toBe(502);
    expect((await copy())?.removed).toBe(true);
    // Someone put a newer version there meanwhile: OCS still opens the one on its card.
    node?.versions.splice(0, 1, data);
    await drive.upload('root', 'plan.pdf', new TextEncoder().encode('newer'), 'application/pdf');
    expect(await (await open(drive)).text()).toBe('the plan');
    expect((await copy())?.removed).toBe(false);
    expect(await (await open()).text()).toBe('the plan');
  });
});

describe('receiveWikiPicture (D-96)', () => {
  const picture = (name: string, bytes: string) => {
    const f = new FormData();
    f.set('file', new File([Buffer.from(bytes, 'latin1')], name, { type: 'image/png' }));
    return f;
  };
  it('keeps a picture and shows it; another type under its name, or a role that does not write, leaves nothing', async () => {
    const store = localObjectStore(dir);
    const before = (await filesIn(dir)).length;
    const png = '\u0089PNG picture';
    const out = await receiveWikiPicture(t, store, pm, picture('beam.png', png));
    expect(out.status).toBe(201);
    const { id } = out.body as { id: string };
    const shown = await fileResponse(t, store, pm, id, wikiPicture);
    expect(shown.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await shown.arrayBuffer()).toString('latin1')).toBe(png);
    expect((await receiveWikiPicture(t, store, pm, picture('page.png', '<html>'))).status).toBe(415);
    const finance = aStaffActor({ roles: ['finance'] });
    await expect(receiveWikiPicture(t, store, finance, picture('a.png', png))).rejects.toBeInstanceOf(
      Forbidden,
    );
    expect(await filesIn(dir)).toHaveLength(before + 1);
  });
});
