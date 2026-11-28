// D-46 audit: read the team-space tree below the SOP-DEL-02 root (read only, nothing is written). Depth-limited so a
// stray deep tree cannot run away; folders starting with "_" (templates, archives, intake register) are skipped.
import type { DingtalkDrive } from './port.ts';

export interface WalkedFile {
  readonly id: string;
  readonly name: string;
  /** Folder names from below the root down to the file's folder. */
  readonly folders: readonly string[];
}

export async function walkFiles(
  drive: DingtalkDrive,
  rootPath: readonly string[],
  maxDepth = 8,
): Promise<WalkedFile[]> {
  let current = await drive.root();
  for (const name of rootPath) {
    const next = (await drive.list(current)).find((e) => e.type === 'folder' && e.name === name);
    if (!next) return [];
    current = next.id;
  }
  const out: WalkedFile[] = [];
  const visit = async (id: string, folders: string[]) => {
    for (const e of await drive.list(id)) {
      if (e.type === 'file') out.push({ id: e.id, name: e.name, folders });
      else if (!e.name.startsWith('_') && folders.length < maxDepth) await visit(e.id, [...folders, e.name]);
    }
  };
  await visit(current, []);
  return out;
}
