import { describe, expect, it } from 'vitest';
import {
  addDays,
  addWorkingDays,
  calendarOfCountry,
  CalendarDataMissing,
  easterSunday,
  isHoliday,
  isWorkingDay,
  localDateIn,
  workingDaysBetween,
  type CalendarId,
} from '../index.ts';

describe('China (State Council notice for 2026)', () => {
  it('make-up Saturday 14 Feb 2026 is a working day; Spring Festival Monday 16 Feb is not', () => {
    expect(isWorkingDay('2026-02-14', 'CN')).toBe(true);
    expect(isWorkingDay('2026-02-16', 'CN')).toBe(false);
  });

  it('counts a 5-working-day intake condition across National Day and the make-up Saturday (SOP-DEL-01 §8)', () => {
    // 30 Sep → Oct 1–7 off → 8 Thu, 9 Fri, 10 Sat (make-up), 12 Mon, 13 Tue.
    expect(addWorkingDays('2026-09-30', 5, 'CN')).toBe('2026-10-13');
  });

  it('refuses to compute a year without official data instead of guessing (2028)', () => {
    expect(() => isWorkingDay('2028-02-08', 'CN')).toThrow(CalendarDataMissing);
  });
});

describe('China (State Council notice for 2027)', () => {
  it.each([
    '2027-01-01',
    '2027-01-02',
    '2027-01-03',
    '2027-02-05',
    '2027-02-06',
    '2027-02-07',
    '2027-02-08',
    '2027-02-09',
    '2027-02-10',
    '2027-02-11',
    '2027-02-12',
    '2027-02-13',
    '2027-04-03',
    '2027-04-04',
    '2027-04-05',
    '2027-05-01',
    '2027-05-02',
    '2027-05-03',
    '2027-05-04',
    '2027-05-05',
    '2027-06-09',
    '2027-09-15',
    '2027-10-01',
    '2027-10-02',
    '2027-10-03',
    '2027-10-04',
    '2027-10-05',
    '2027-10-06',
    '2027-10-07',
  ])('%s is a holiday and not a working day', (date) => {
    expect(isHoliday(date, 'CN')).toBe(true);
    expect(isWorkingDay(date, 'CN')).toBe(false);
  });

  it.each(['2027-01-31', '2027-02-14', '2027-05-08', '2027-09-26', '2027-10-09'])(
    '%s is a make-up working weekend day and not a holiday',
    (date) => {
      expect(isWorkingDay(date, 'CN')).toBe(true);
      expect(isHoliday(date, 'CN')).toBe(false);
    },
  );

  it.each([
    ['2026-12-31', 1, '2027-01-04'],
    ['2027-02-04', 1, '2027-02-14'],
    ['2027-09-30', 3, '2027-10-11'],
  ] as const)('%s plus %i working days is %s', (from, days, expected) => {
    expect(addWorkingDays(from, days, 'CN')).toBe(expected);
  });
});

describe('Europe — nationwide public holidays', () => {
  it.each([
    [2025, '2025-04-20'],
    [2026, '2026-04-05'],
    [2027, '2027-03-28'],
  ])('Easter Sunday %i is %s', (year, date) => {
    expect(easterSunday(year)).toBe(date);
  });

  const holidays: [CalendarId, string, string][] = [
    ['ES', '2026-04-03', 'Good Friday'],
    ['ES', '2026-10-12', 'Fiesta Nacional'],
    ['DE', '2026-05-14', 'Ascension'],
    ['DE', '2026-05-25', 'Whit Monday'],
    ['PT', '2026-06-04', 'Corpus Christi'],
    ['PT', '2026-04-25', 'Freedom Day'],
    ['GB', '2026-08-31', 'Summer bank holiday'],
    ['GB', '2026-12-28', 'Boxing Day substitute (26 Dec is a Saturday)'],
    ['GB', '2027-12-27', 'Christmas substitute (25 Dec is a Saturday)'],
    ['GB', '2027-12-28', 'Boxing Day substitute (26 Dec is a Sunday)'],
    ['AT', '2026-10-26', 'National Day'],
    ['BE', '2026-07-21', 'National Day'],
    ['EE', '2026-06-23', 'Victory Day'],
    ['FR', '2026-07-14', 'Bastille Day'],
    ['FR', '2027-05-06', 'Ascension'],
    ['IT', '2026-06-02', 'Republic Day'],
    ['IT', '2027-10-04', 'San Francesco, from 2026'],
    ['MT', '2026-09-21', 'Independence Day'],
    ['NL', '2026-04-27', "King's Day"],
    ['PL', '2026-06-04', 'Corpus Christi'],
    ['PL', '2026-12-24', 'Christmas Eve, from 2025'],
    ['GR', '2027-03-15', 'Clean Monday'],
    ['GR', '2027-05-03', 'Orthodox Easter Monday'],
    ['GR', '2026-04-10', 'Orthodox Good Friday'],
    ['LT', '2027-03-11', 'Restoration of Independence'],
    ['LT', '2027-07-06', 'Statehood Day'],
    ['LV', '2027-05-04', 'Restoration of Independence'],
    ['LV', '2028-11-20', 'Proclamation Day (18 Nov is a Saturday)'],
    ['SE', '2027-06-25', 'Midsummer Eve'],
    ['SE', '2027-05-06', 'Ascension'],
  ];
  it.each(holidays)('%s %s is a holiday (%s)', (calendar, date) => {
    expect(isHoliday(date, calendar)).toBe(true);
    expect(isWorkingDay(date, calendar)).toBe(false);
  });

  it('Greece works on the Easter Monday of the others', () => {
    expect(isWorkingDay('2027-03-29', 'GR')).toBe(true);
    expect(isWorkingDay('2027-03-29', 'LT')).toBe(false);
  });

  it('Easter Monday is a working day in Spain (not a national holiday) but not in Germany', () => {
    expect(isWorkingDay('2026-04-06', 'ES')).toBe(true);
    expect(isWorkingDay('2026-04-06', 'DE')).toBe(false);
  });

  it('a holiday counts only from the year it applies; a country without Good Friday off works on it', () => {
    expect(isHoliday('2025-10-04', 'IT')).toBe(false);
    expect(isWorkingDay('2024-12-24', 'PL')).toBe(true);
    expect(isWorkingDay('2026-04-03', 'FR')).toBe(true);
  });

  it('weekends are never working days in Europe', () => {
    expect(isWorkingDay('2026-11-07', 'ES')).toBe(false);
    expect(isWorkingDay('2026-11-08', 'GB')).toBe(false);
  });
});

describe('working-day arithmetic', () => {
  it('2 working days after Friday 13 Feb 2026 in China land on Tuesday 24 Feb (Sat 14 counts, festival does not)', () => {
    expect(addWorkingDays('2026-02-13', 2, 'CN')).toBe('2026-02-24');
  });

  it('counts working days after `from` up to and including `to`', () => {
    // Spain, 1–7 Apr 2026: Thu 2 ✓, Fri 3 Good Friday ✗, Mon 6 ✓, Tue 7 ✓.
    expect(workingDaysBetween('2026-04-01', '2026-04-07', 'ES')).toBe(3);
    expect(workingDaysBetween('2026-04-07', '2026-04-01', 'ES')).toBe(0);
  });

  it('adding zero working days returns the start date', () => {
    expect(addWorkingDays('2026-11-07', 0, 'DE')).toBe('2026-11-07');
  });

  it('rejects malformed dates', () => {
    expect(() => isWorkingDay('2026-02-30', 'ES')).toThrow(/Not a calendar date/);
    expect(() => addWorkingDays('2026-11-02', -1, 'ES')).toThrow();
  });
});

describe('localDateIn', () => {
  it('gives the calendar date in the person’s time zone', () => {
    const instant = new Date('2026-11-02T17:30:00Z');
    expect(localDateIn(instant, 'Asia/Shanghai')).toBe('2026-11-03');
    expect(localDateIn(instant, 'Europe/Madrid')).toBe('2026-11-02');
  });
});

describe('calendarOfCountry — the project country calendar, GB where none exists yet', () => {
  it.each([
    ['CN', 'CN'],
    ['ES', 'ES'],
    ['GB', 'GB'],
    ['FR', 'FR'],
    ['TR', 'GB'],
    ['', 'GB'],
  ] as const)('%s → %s', (country, calendar) => {
    expect(calendarOfCountry(country)).toBe(calendar);
  });
});

describe('Japan — national holidays, against the list of the Cabinet Office', () => {
  const LIST = {
    2026: '01-01 01-12 02-11 02-23 03-20 04-29 05-03 05-04 05-05 05-06 07-20 08-11 09-21 09-22 09-23 10-12 11-03 11-23',
    2027: '01-01 01-11 02-11 02-23 03-21 03-22 04-29 05-03 05-04 05-05 07-19 08-11 09-20 09-23 10-11 11-03 11-23',
  };
  it.each(Object.entries(LIST))('%s', (year, days) => {
    const all = Array.from({ length: 365 }, (_, n) => addDays(`${year}-01-01`, n));
    expect(all.filter((d) => isHoliday(d, 'JP')).map((d) => d.slice(5))).toEqual(days.split(' '));
  });
});
