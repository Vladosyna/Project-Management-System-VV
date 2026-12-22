// lifecycle.publicHolidays.read — E3: the public holidays that fall on a working weekday in the markets we install in, for
// the installation board. A country without its own calendar is named, never guessed (domain/rules.md, calendars).
import { z } from 'zod';
import {
  addDays,
  calendarIds,
  CalendarDataMissing,
  isHoliday,
  weekday,
  type CalendarId,
} from '../../calendar/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';

const MAX_DAYS = 500;

export const publicHolidays = defineQuery({
  name: 'lifecycle.publicHolidays.read',
  permission: lifecyclePermissions.publicHolidays,
  input: z.object({
    countryCodes: z.array(z.string().regex(/^[A-Z]{2}$/)).max(60),
    from: z.iso.date(),
    days: z.number().int().min(1).max(MAX_DAYS),
  }),
  handle: (_ctx, i) => {
    const known = (c: string): c is CalendarId => (calendarIds as readonly string[]).includes(c);
    const countries = [...new Set(i.countryCodes)].sort();
    const holidays = countries.filter(known).flatMap((countryCode) =>
      Array.from({ length: i.days }, (_, n) => addDays(i.from, n)).flatMap((date) => {
        if (weekday(date) === 0 || weekday(date) === 6) return [];
        try {
          return isHoliday(date, countryCode) ? [{ date, countryCode }] : [];
        } catch (e) {
          if (e instanceof CalendarDataMissing) return []; // a later Chinese year not published yet
          throw e;
        }
      }),
    );
    return Promise.resolve({
      holidays: holidays.sort((a, b) => a.date.localeCompare(b.date)),
      withoutCalendar: countries.filter((c) => !known(c)),
    });
  },
});
