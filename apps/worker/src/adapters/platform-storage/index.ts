// The platform's shipped devices (D-77): read only.
export { createPlatformStorage, PlatformStorageError } from './client.ts';
export type { PlatformStorage, ShippedDevice } from './client.ts';
export { fakePlatformStorage } from './fake.ts';
