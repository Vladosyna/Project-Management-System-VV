// Public holidays on the installation schedule (E3): a line above the board, and a warning on the day being planned.
// A country without a calendar in OCS is named: "no holiday shown" must not read as "no holiday".
import { useEffect, useState } from 'react';
import { useI18n } from '@ocs/ui';
import { loadPublicHolidays, type PublicHolidays } from '../api.ts';
import { countryName, dayLabel } from '../dates.ts';

const NONE: PublicHolidays = { holidays: [], withoutCalendar: [] };

export function useHolidays(countries: readonly string[], from: string, days: number): PublicHolidays {
  const [data, setData] = useState(NONE);
  const key = countries.join(',');
  useEffect(() => {
    let active = true;
    if (key)
      loadPublicHolidays(key.split(','), from, days).then(
        (d) => {
          if (active) setData(d);
        },
        () => {
          if (active) setData(NONE); // the board works without them
        },
      );
    return () => {
      active = false;
    };
  }, [key, from, days]);
  return data;
}

export function BoardHolidays(props: { countries: readonly string[]; from: string; days: number }) {
  const { t, language } = useI18n();
  const { holidays, withoutCalendar } = useHolidays(props.countries, props.from, props.days);
  const names = (codes: readonly string[]) => codes.map((c) => countryName(c, language)).join(', ');
  const dates = [...new Set(holidays.map((h) => h.date))];
  return (
    <>
      {dates.length > 0 ? (
        <p>
          {t('schedule.holidays', {
            list: dates
              .map(
                (d) =>
                  `${dayLabel(d, language)} — ${names(holidays.filter((h) => h.date === d).map((h) => h.countryCode))}`,
              )
              .join('; '),
          })}
        </p>
      ) : null}
      {withoutCalendar.length > 0 ? (
        <p>{t('schedule.noCalendar', { list: names(withoutCalendar) })}</p>
      ) : null}
    </>
  );
}

/** Under the date being planned: it is a public holiday in the store's country. A warning, never a refusal. */
export function DayWarning(props: { country: string; date: string }) {
  const { t, language } = useI18n();
  const { holidays } = useHolidays([props.country], props.date, 1);
  return holidays.some((h) => h.date === props.date) ? (
    <p role="status">
      {t('schedule.onHoliday', {
        date: dayLabel(props.date, language),
        country: countryName(props.country, language),
      })}
    </p>
  ) : null;
}
