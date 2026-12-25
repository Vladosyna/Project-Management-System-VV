// E3 — public holidays for the installation board.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { publicHolidays } from '../queries/public-holidays.ts';

const pm = aStaffActor({ roles: ['pm'] });
let testDb: TestDatabase;
let t: TestKernel;
beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, publicHolidays.permission);
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('lists weekday holidays per country; a country without a calendar is named', async () => {
  const r = await t.kernel.read(publicHolidays, pm, {
    countryCodes: ['ES', 'FR', 'TR', 'ES'],
    from: '2026-12-21',
    days: 14,
  });
  // 26 December is no holiday in Spain or France; 1 January 2027 is a Friday.
  expect(r).toEqual({
    holidays: [
      { date: '2026-12-25', countryCode: 'ES' },
      { date: '2026-12-25', countryCode: 'FR' },
      { date: '2027-01-01', countryCode: 'ES' },
      { date: '2027-01-01', countryCode: 'FR' },
    ],
    withoutCalendar: ['TR'],
  });
});

it('a Chinese year not published yet is left out, not an error', async () => {
  const r = await t.kernel.read(publicHolidays, pm, { countryCodes: ['CN'], from: '2027-12-30', days: 5 });
  expect(r.holidays).toEqual([]);
});
