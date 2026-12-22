// R4 (domain/rules.md) — examples.
import { expect, it } from 'vitest';
import { installationLate } from '../late-installation.ts';

const at = (workingDaysToInstallation: number | null, reached: string[] = [], readinessAtRisk = false) =>
  installationLate({ workingDaysToInstallation, reached, readinessAtRisk });

it('asks from the first working day after the planned day, not on the day', () => {
  expect(at(0)).toBe(false);
  expect(at(-1)).toBe(true);
  expect(at(-10)).toBe(true);
  expect(at(null)).toBe(false);
});
it('not once the installation is recorded, nor while R9 asks already', () => {
  expect(at(-3, ['go_no_go', 'installed'])).toBe(false);
  expect(at(-3, [], true)).toBe(false);
});
