// D-46 audit (dry run) against the fake Drive: files are matched to projects by Project ID and slot (L folder number,
// S file prefix); a file without a slot, an unknown Project ID and client-level files are reported, nothing written.
import { describe, expect, it } from 'vitest';
import { fakeDingtalkDrive, walkFiles } from '../../adapters/dingtalk-drive/index.ts';
import { auditFolders } from '../folder-audit.ts';

const bytes = new Uint8Array([1]);
const root = ['Space', 'Archive'];

async function world() {
  const { drive, nodes } = fakeDingtalkDrive();
  const mk = async (parent: string, name: string) => (await drive.createFolder(parent, name)).id;
  const space = await mk('root', 'Space');
  const archive = await mk(space, 'Archive');
  await mk(archive, '_TEMPLATE-S');
  const client = await mk(archive, 'Client A');
  const general = await mk(client, '00_General');
  await drive.upload(general, 'Framework agreement.pdf', bytes, 'application/pdf');
  const pt = await mk(client, 'Portugal');
  const s1 = await mk(pt, 'CLIENTA-PT-LIS-001 Store 001'); // Standard S
  await drive.upload(s1, '01_PO-1.pdf', bytes, 'application/pdf');
  await drive.upload(s1, 'photo.jpg', bytes, 'image/jpeg'); // no slot prefix
  const lisbon = await mk(pt, 'Lisbon');
  const l1 = await mk(lisbon, 'CLIENTA-PT-LIS-002 Mall'); // Standard L
  await drive.upload(await mk(l1, '06_Installation'), 'Report.pdf', bytes, 'application/pdf');
  const gone = await mk(pt, 'CLIENTA-PT-LIS-099 Old store');
  await drive.upload(gone, '01_PO.pdf', bytes, 'application/pdf');
  return { drive, nodes };
}

describe('DingTalk folder audit (dry run)', () => {
  it('matches files to projects by Project ID and slot, and reports the rest', async () => {
    const { drive, nodes } = await world();
    const before = nodes.size;
    const files = await walkFiles(drive, root);
    const report = auditFolders(files, [
      { id: 's1', projectId: 'CLIENTA-PT-LIS-001', standard: 'S' },
      { id: 's2', projectId: 'CLIENTA-PT-LIS-002', standard: 'L' },
    ]);
    expect(report.matched.map((m) => [m.projectId, m.name, m.slot])).toEqual([
      ['CLIENTA-PT-LIS-001', '01_PO-1.pdf', '01'],
      ['CLIENTA-PT-LIS-002', 'Report.pdf', '06'],
    ]);
    expect(report.noSlot.map((n) => n.name)).toEqual(['photo.jpg']);
    expect(report.unknownProject.map((u) => u.projectId)).toEqual(['CLIENTA-PT-LIS-099']);
    expect(report.outsideProjects).toBe(1);
    expect(nodes.size).toBe(before); // read only
  });

  it('a missing root gives an empty report', async () => {
    const { drive } = fakeDingtalkDrive();
    expect(await walkFiles(drive, ['Nowhere'])).toEqual([]);
  });
});
