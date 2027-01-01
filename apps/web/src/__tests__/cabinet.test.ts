// PC AC1 (D-83): what an installer sees first. Anonymised data only.
import { expect, it } from 'vitest';
import type { PartnerJob } from '../api.ts';
import { firstPart, jobsInOrder, partsOf } from '../cabinet.ts';

const job = (id: string, status: string, scheduledOn: string | null): PartnerJob => ({
  id,
  projectId: `CLIENTA-IT-MIL-${id}`,
  store: `Store ${id}`,
  city: 'City',
  countryCode: 'IT',
  scope: 'full',
  sensorCount: 4,
  sowVersion: 'v2',
  sowSentOn: '2026-12-01',
  scheduledOn,
  status,
});

it('the next visit comes first, one without a date after them, and what is over at the end, the latest first', () => {
  const jobs = [
    job('1', 'done', '2026-11-10'),
    job('2', 'approved', null),
    job('3', 'scheduled', '2027-01-20'),
    job('4', 'done', '2026-12-10'),
    job('5', 'attended_not_ready', '2027-01-05'),
  ];
  expect(jobsInOrder(jobs).map((j) => j.id)).toEqual(['5', '3', '2', '4', '1']);
});

it('opens the people before the visit and the cameras from its day on', () => {
  const on = (status: string, day: string | null) => firstPart(job('1', status, day), '2027-01-14');
  expect(on('approved', null)).toBe('people');
  expect(on('scheduled', '2027-01-15')).toBe('people');
  expect(on('scheduled', '2027-01-14')).toBe('cameras');
  expect(on('done', '2026-12-10')).toBe('cameras');
});

it('the store part is there until the work is over', () => {
  expect(partsOf(job('1', 'attended_not_ready', null))).toContain('store');
  for (const status of ['done', 'cancelled']) expect(partsOf(job('1', status, null))).not.toContain('store');
});
