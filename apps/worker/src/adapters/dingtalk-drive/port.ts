// DingTalk Drive adapter (D-46, 07-integrations.md "Drive"): the few operations the upload worker needs. The real
// client (client.ts: organisation app, Client ID/Secret from the secret store, service-account operator) and the
// fake (ocs-integration §1) both implement this port. Nothing here logs tokens or
// file contents.
export interface DriveEntry {
  readonly id: string;
  readonly name: string;
  readonly type: 'folder' | 'file';
}

export interface DriveUpload {
  readonly dentryId: string;
  readonly version: string;
  /** Opens the file in DingTalk (browser or client); DingTalk checks the person's access. */
  readonly url: string;
}

export interface DingtalkDrive {
  /** The team space's root folder id. */
  root(): Promise<string>;
  /** Direct children of a folder. */
  list(folderId: string): Promise<DriveEntry[]>;
  createFolder(parentId: string, name: string): Promise<DriveEntry>;
  /** Uploads a file; a file of the same name in the folder becomes a new version, never a duplicate. */
  upload(folderId: string, name: string, data: Uint8Array, mimeType: string): Promise<DriveUpload>;
}

export class DriveError extends Error {}
