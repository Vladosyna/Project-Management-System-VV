// In-memory list of shipped devices for tests and local development (ocs-integration §1). Invented data only.
import { PlatformStorageError, type PlatformStorage, type ShippedDevice } from './client.ts';

export const fakePlatformStorage = (
  byDay: Readonly<Record<string, readonly ShippedDevice[]>>,
): PlatformStorage & { fail: boolean } => ({
  fail: false,
  shippedOn(day) {
    return this.fail
      ? Promise.reject(new PlatformStorageError('list: HTTP 502'))
      : Promise.resolve([...(byDay[day] ?? [])]);
  },
});
