import { describe, expect, it } from 'vitest';
import { deviceGaps, type ReadDevice } from '../device-gaps.ts';

const read = new Date('2026-12-25T10:00:00Z');
const before = new Date('2026-12-20T10:00:00Z');
const camera = (over: Partial<ReadDevice> = {}): ReadDevice => ({
  platformStatus: 'online',
  offlineSince: null,
  syncedAt: read,
  registeredAt: before,
  ...over,
});

describe('deviceGaps (D-98)', () => {
  it('says nothing for a store never read, or with every camera online and known on both sides', () => {
    expect(deviceGaps([])).toBeNull();
    expect(deviceGaps([camera({ syncedAt: null, platformStatus: null })])).toBeNull();
    expect(deviceGaps([camera(), camera({ platformStatus: 'disabled' })])).toBeNull();
  });

  it('counts offline cameras and the longest time offline', () => {
    const later = new Date('2026-12-24T10:00:00Z');
    expect(
      deviceGaps([
        camera(),
        camera({ platformStatus: 'offline', offlineSince: later }),
        camera({ platformStatus: 'offline', offlineSince: before }),
        camera({ platformStatus: 'disabled' }),
      ]),
    ).toMatchObject({ cameras: 3, offline: 2, offlineSince: before.toISOString(), notInOcs: 0 });
  });

  it('counts cameras only one side knows; one the platform dropped is no longer offline', () => {
    expect(
      deviceGaps([
        camera({ registeredAt: null }),
        camera({ syncedAt: before, platformStatus: 'offline', offlineSince: before }),
        camera({ syncedAt: null, platformStatus: null }),
      ]),
    ).toMatchObject({ cameras: 1, offline: 0, notInOcs: 1, notOnPlatform: 2, readAt: read.toISOString() });
  });

  it('waits for the next reading of a camera registered after the last one', () => {
    const now = new Date('2026-12-25T11:00:00Z');
    expect(
      deviceGaps([camera(), camera({ syncedAt: null, platformStatus: null, registeredAt: now })]),
    ).toBeNull();
  });
});
