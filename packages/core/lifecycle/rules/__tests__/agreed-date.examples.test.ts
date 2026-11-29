// R8 (domain/rules.md §8, D-44 (4)) — examples: a planned installation 20 working days away or closer (the project
// country's calendar, as R32) whose date is not agreed with the market → P1 alert to the PM. Boundaries: exactly D−20 →
// alert; D−21 → none; agreed → none; no planned date → none; installed → none.
import { describe, expect, it } from 'vitest';
import { dateNotAgreedAtD20 } from '../agreed-date.ts';
import { agreedDateRule } from '../agreed-date.config.ts';

const examples = [
  { input: { workingDaysToInstallation: 20, agreedOn: null, reached: [] }, alert: true },
  { input: { workingDaysToInstallation: 21, agreedOn: null, reached: [] }, alert: false },
  { input: { workingDaysToInstallation: 3, agreedOn: null, reached: [] }, alert: true },
  { input: { workingDaysToInstallation: 20, agreedOn: '2026-11-20', reached: [] }, alert: false },
  { input: { workingDaysToInstallation: null, agreedOn: null, reached: [] }, alert: false },
  { input: { workingDaysToInstallation: -1, agreedOn: null, reached: ['installed'] }, alert: false },
] as const;

describe(`${agreedDateRule.cite} installation date not agreed at D−20`, () => {
  it.each(examples)(
    '$input.workingDaysToInstallation days, agreed $input.agreedOn → $alert',
    ({ input, alert }) => {
      expect(dateNotAgreedAtD20(input)).toBe(alert);
    },
  );
});
