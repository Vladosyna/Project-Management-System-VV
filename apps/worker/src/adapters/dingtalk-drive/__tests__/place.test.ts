// D-46 (2), SOP-DEL-02 §3: placing a file reuses existing folders (matched by name, case-insensitive), creates only
// the missing ones, and a second upload of the same name is a new version, not a duplicate. No network.
import { describe, expect, it } from 'vitest';
import { fakeDingtalkDrive } from '../fake.ts';
import { placeFile } from '../place.ts';

const path = ['Team space', 'Archive', 'Client A', 'Portugal', 'CLIENTA-PT-LIS-001 Store 001'];
const bytes = new TextEncoder().encode('PO');

describe('placeFile (fake DingTalk Drive)', () => {
  it('creates the missing folders once and reuses an existing client folder by name', async () => {
    const { drive, nodes, pathOf } = fakeDingtalkDrive();
    const space = await drive.createFolder('root', 'Team space');
    const archive = await drive.createFolder(space.id, 'Archive');
    await drive.createFolder(archive.id, 'client a'); // made by hand, other case
    const first = await placeFile(drive, {
      folders: path,
      fileName: '01_PO-1.pdf',
      data: bytes,
      mimeType: 'application/pdf',
    });
    expect(pathOf(first.dentryId)).toEqual([
      'Team space',
      'Archive',
      'client a',
      'Portugal',
      path[4],
      '01_PO-1.pdf',
    ]);
    const folders = [...nodes.values()].filter((n) => n.type === 'folder').length;
    const again = await placeFile(drive, {
      folders: path,
      fileName: '01_PO-1.pdf',
      data: bytes,
      mimeType: 'application/pdf',
    });
    expect([...nodes.values()].filter((n) => n.type === 'folder').length).toBe(folders);
    expect(again).toMatchObject({ dentryId: first.dentryId, version: '2' });
    expect(first.folderPath).toBe(path.join(' / '));
  });

  it('passes an upload failure to the caller (the worker counts it)', async () => {
    const { drive } = fakeDingtalkDrive({ failUploads: 1 });
    await expect(
      placeFile(drive, { folders: path, fileName: 'x.pdf', data: bytes, mimeType: 'application/pdf' }),
    ).rejects.toThrow('upload failed');
  });

  it("uses the client's own project folder found by Project ID, extra levels and all (Vlad, 28 Nov)", async () => {
    const { drive, pathOf } = fakeDingtalkDrive();
    const space = await drive.createFolder('root', 'Team space');
    const archive = await drive.createFolder(space.id, 'Archive');
    const client = await drive.createFolder(archive.id, 'Client A');
    const country = await drive.createFolder(client.id, 'Portugal');
    const kind = await drive.createFolder(country.id, 'New deployment');
    const shape = await drive.createFolder(kind.id, 'Boutique');
    await drive.createFolder(shape.id, 'CLIENTA-PT-LIS-001 Campo');
    const done = await placeFile(drive, {
      folders: path,
      fileName: '01_PO-1.pdf',
      data: bytes,
      mimeType: 'application/pdf',
    });
    expect(pathOf(done.dentryId)).toEqual([
      'Team space',
      'Archive',
      'Client A',
      'Portugal',
      'New deployment',
      'Boutique',
      'CLIENTA-PT-LIS-001 Campo',
      '01_PO-1.pdf',
    ]);
    expect(done.folderPath).toContain('New deployment / Boutique / CLIENTA-PT-LIS-001 Campo');
  });
});
