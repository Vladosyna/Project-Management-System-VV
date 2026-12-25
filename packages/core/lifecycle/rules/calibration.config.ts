// R3, R10, R11, R50 (domain/rules.md); D-34 C2 — "install allowed, calibration blocked without written confirmation" of the DPIA.
export const calibrationRule = {
  cite: 'D-34 C2; R10 (domain/rules.md)',
  /** How long a client opens access, unless the request says otherwise. */
  accessHours: 48,
  /** R3 (P1): calendar days after the installation without a calibration done. */
  daysAfterInstallation: 7,
  /** R3 looks at installations from this day on: older stores were calibrated before OCS recorded it. */
  installedFrom: '2027-01-01',
  /** R11 (P1): hours of access left. */
  hoursLeft: 6,
  levels: { r50: 'P2', r3: 'P1', r10: 'P0', r11: 'P1' },
} as const;
