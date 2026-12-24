// @ocs/worker — Background jobs (pg-boss): mail intake, DingTalk, device platform, alerts, AI agent.
// Public API for the other apps: the DHL Push adapter the API's webhook route uses (E14).
export { createDhlPush, fakeDhlPush, hookTokenMatches, readPush } from './adapters/dhl-tracking/index.ts';
export type { DhlPush } from './adapters/dhl-tracking/index.ts';
/** D-77: the devices the platform shipped, for the API's factory list. */
export {
  createPlatformStorage,
  fakePlatformStorage,
  PlatformStorageError,
} from './adapters/platform-storage/index.ts';
export type { PlatformStorage, ShippedDevice } from './adapters/platform-storage/index.ts';
/** D-46, D-95: the store and the virus scan of files, the same for the API and the mail job. */
export { localObjectStore } from './adapters/object-store/index.ts';
export type { ObjectStore } from './adapters/object-store/index.ts';
/** D-97: a file whose copy left the server is fetched back from DingTalk. */
export { dingtalkDriveFromEnv, fakeDingtalkDrive } from './adapters/dingtalk-drive/index.ts';
export type { DingtalkDrive } from './adapters/dingtalk-drive/index.ts';
export { clamavScanner } from './adapters/file-scanner/index.ts';
export type { FileScanner } from './adapters/file-scanner/index.ts';
