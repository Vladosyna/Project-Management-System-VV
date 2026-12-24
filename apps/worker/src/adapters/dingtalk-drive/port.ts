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

/** What DingTalk says about a file now. */
export interface DriveFileState {
  readonly version: string;
  readonly size: number;
}

export interface DingtalkDrive {
  /** The team space's root folder id. */
  root(): Promise<string>;
  /** Direct children of a folder. */
  list(folderId: string): Promise<DriveEntry[]>;
  createFolder(parentId: string, name: string): Promise<DriveEntry>;
  /** Uploads a file; a file of the same name in the folder becomes a new version, never a duplicate. */
  upload(folderId: string, name: string, data: Uint8Array, mimeType: string): Promise<DriveUpload>;
  /** The file's current version and size; undefined when DingTalk no longer has it in the space (D-97). */
  state(dentryId: string): Promise<DriveFileState | undefined>;
  /** Reads one version of a file; refuses one larger than `maxBytes` (D-97). */
  download(dentryId: string, version: string, maxBytes: number): Promise<Uint8Array<ArrayBuffer>>;
}

export class DriveError extends Error {}
