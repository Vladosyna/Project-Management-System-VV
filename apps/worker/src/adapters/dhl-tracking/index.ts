// DHL tracking adapter (E14): read-only client, status mapping, fake.
export { createDhlTracking, fakeDhlTracking, mapStatus, TrackingError } from './client.ts';
export type { DhlTracking, TrackedStatus, Tracking } from './client.ts';
