// DingTalk Drive adapter (D-46): port, path placement, fake. Real client: client.ts (enterprise storage OpenAPI v1.0).
export { DriveError } from './port.ts';
export type { DingtalkDrive, DriveEntry, DriveFileState, DriveUpload } from './port.ts';
export { ensureFolders, placeFile } from './place.ts';
export { fakeDingtalkDrive } from './fake.ts';
export { createDingtalkDrive } from './client.ts';
export type { DriveConfig } from './client.ts';
export { dingtalkDriveFromEnv } from './from-env.ts';
export { readBack } from './read-back.ts';
export type { ReadBack } from './read-back.ts';
export { walkFiles } from './walk.ts';
export type { WalkedFile } from './walk.ts';
