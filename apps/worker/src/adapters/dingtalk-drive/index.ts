// DingTalk Drive adapter (D-46): port, path placement, fake. The real client follows with the app credentials (Q5).
export { DriveError } from './port.ts';
export type { DingtalkDrive, DriveEntry, DriveUpload } from './port.ts';
export { ensureFolders, placeFile } from './place.ts';
export { fakeDingtalkDrive } from './fake.ts';
export { walkFiles } from './walk.ts';
export type { WalkedFile } from './walk.ts';
