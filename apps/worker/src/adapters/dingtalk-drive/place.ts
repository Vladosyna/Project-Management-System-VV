// D-46 (2), SOP-DEL-02 §3: put one file at its folder path. Each level is matched by name first (existing client and
// country folders keep their names) and created only when missing, so a second run reuses every folder.
import type { DingtalkDrive, DriveUpload } from './port.ts';

/** Same name, ignoring case and surrounding spaces: "client a" matches "Client A". */
const same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

export async function ensureFolders(drive: DingtalkDrive, folders: readonly string[]): Promise<string> {
  let current = await drive.root();
  for (const name of folders) {
    const found = (await drive.list(current)).find((e) => e.type === 'folder' && same(e.name, name));
    current = found ? found.id : (await drive.createFolder(current, name)).id;
  }
  return current;
}

export async function placeFile(
  drive: DingtalkDrive,
  file: { folders: readonly string[]; fileName: string; data: Uint8Array; mimeType: string },
): Promise<DriveUpload & { folderPath: string }> {
  const folderId = await ensureFolders(drive, file.folders);
  const done = await drive.upload(folderId, file.fileName, file.data, file.mimeType);
  return { ...done, folderPath: file.folders.join(' / ') };
}
