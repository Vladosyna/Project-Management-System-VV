// D-46 (2), SOP-DEL-02 §3: put one file at its folder path. First the project folder is looked up by its Project ID
// anywhere below the client folder, so a client's own extra levels (e.g. "New deployment / Transition", "Island /
// Boutique") are respected (Vlad, 28 Nov). Only when no folder carries the Project ID is the SOP-DEL-02 path built:
// each level matched by name first (existing client and country folders keep their names), created only when
// missing, so a second run reuses every folder.
import type { DingtalkDrive, DriveUpload } from './port.ts';

/** Same name, ignoring case and surrounding spaces: "client a" matches "Client A". */
const same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
const PROJECT_ID = /\b[A-Z]{1,8}-[A-Z]{2}-[A-Z]{3}-\d{3}\b/;
/** How deep below the client folder a project folder is looked for. */
const SEARCH_DEPTH = 5;

async function ensureFrom(drive: DingtalkDrive, start: string, folders: readonly string[]): Promise<string> {
  let current = start;
  for (const name of folders) {
    const found = (await drive.list(current)).find((e) => e.type === 'folder' && same(e.name, name));
    current = found ? found.id : (await drive.createFolder(current, name)).id;
  }
  return current;
}

export async function ensureFolders(drive: DingtalkDrive, folders: readonly string[]): Promise<string> {
  return ensureFrom(drive, await drive.root(), folders);
}

/** The folder whose name carries the Project ID, below `start` (breadth first), with its path from `start`. */
async function findProjectFolder(drive: DingtalkDrive, start: string, projectId: string) {
  let level: { id: string; path: string[] }[] = [{ id: start, path: [] }];
  for (let depth = 0; depth < SEARCH_DEPTH && level.length > 0; depth++) {
    const next: { id: string; path: string[] }[] = [];
    for (const node of level) {
      for (const e of await drive.list(node.id)) {
        if (e.type !== 'folder') continue;
        if (e.name.toUpperCase().includes(projectId)) return { id: e.id, path: [...node.path, e.name] };
        next.push({ id: e.id, path: [...node.path, e.name] });
      }
    }
    level = next;
  }
  return undefined;
}

export async function placeFile(
  drive: DingtalkDrive,
  file: {
    folders: readonly string[];
    fileName: string;
    data: Uint8Array;
    mimeType: string;
    /** Leading folders that make up the client folder (SOP-DEL-02: team space, archive, client). Default 3. */
    clientDepth?: number;
  },
): Promise<DriveUpload & { folderPath: string }> {
  const projectAt = file.folders.findIndex((n) => PROJECT_ID.test(n));
  const clientDepth = file.clientDepth ?? 3;
  if (projectAt >= clientDepth) {
    const projectId = PROJECT_ID.exec(file.folders[projectAt] ?? '')?.[0] ?? '';
    const client = file.folders.slice(0, clientDepth);
    const clientId = await ensureFolders(drive, client);
    const found = await findProjectFolder(drive, clientId, projectId);
    if (found) {
      const below = file.folders.slice(projectAt + 1); // L: the numbered lifecycle folder
      const folderId = await ensureFrom(drive, found.id, below);
      const done = await drive.upload(folderId, file.fileName, file.data, file.mimeType);
      return { ...done, folderPath: [...client, ...found.path, ...below].join(' / ') };
    }
  }
  const folderId = await ensureFolders(drive, file.folders);
  const done = await drive.upload(folderId, file.fileName, file.data, file.mimeType);
  return { ...done, folderPath: file.folders.join(' / ') };
}
