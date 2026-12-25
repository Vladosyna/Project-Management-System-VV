import { describe, expect, it } from 'vitest';
import { camerasToRecord } from '../rules/installed-to-record.ts';

describe('camerasToRecord (R4)', () => {
  const store = {
    cameras: { linked: 4, up: 1 },
    workingDaysToInstallation: -7,
    reached: ['readiness_confirmed'],
  };
  it('asks for the installation once its day has come; without a day, for the cameras that are up', () => {
    expect(camerasToRecord(store)).toBe(4);
    expect(camerasToRecord({ ...store, workingDaysToInstallation: null })).toBe(1);
  });
  it('is silent before the day, without cameras and once recorded', () => {
    expect(camerasToRecord({ ...store, workingDaysToInstallation: 3 })).toBe(0);
    expect(camerasToRecord({ ...store, cameras: undefined })).toBe(0);
    expect(camerasToRecord({ ...store, reached: ['installed'] })).toBe(0);
    expect(camerasToRecord({ ...store, reached: ['accepted'] })).toBe(0);
  });
});
