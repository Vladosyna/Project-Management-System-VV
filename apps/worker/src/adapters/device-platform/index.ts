// Device platform adapter (07-integrations.md "Device platform"): read-only client, response schemas, fake.
export { createDevicePlatform, PlatformError } from './client.ts';
export type { ClientOptions, DevicePlatform, PlatformCredentials } from './client.ts';
export { fieldsOf } from './fields.ts';
export { combinePlatforms } from './many.ts';
export { fakeDevicePlatform, sampleWorld } from './fake.ts';
export type { FakePlatformWorld } from './fake.ts';
export { statusOf, storeStatusOf } from './schema.ts';
export type { Device, Gate, Plaza, PlatformStatus } from './schema.ts';
