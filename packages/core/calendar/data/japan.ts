// Japanese national holidays (国民の祝日に関する法律). Fixed days and "Happy Mondays" follow the law; the two equinoxes
// follow the usual astronomical formula (1980–2099) and are confirmed by the Cabinet Office each February for the next
// year. 2026 and 2027 checked against https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html on 25 Dec 2026.
import { addDays, makeLocalDate, weekday, type LocalDate } from '../local-date.ts';

const equinox = (base: number, year: number) =>
  Math.floor(base + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));

export function japaneseHolidays(year: number): LocalDate[] {
  const day = (month: number, d: number) => makeLocalDate(year, month, d);
  const monday = (month: number, n: number) => {
    const first = day(month, 1);
    return addDays(first, ((8 - weekday(first)) % 7) + (n - 1) * 7);
  };
  const days = new Set<LocalDate>([
    ...[day(1, 1), monday(1, 2), day(2, 11), day(2, 23), day(3, equinox(20.8431, year)), day(4, 29)],
    ...[day(5, 3), day(5, 4), day(5, 5), monday(7, 3), day(8, 11), monday(9, 3)],
    ...[day(9, equinox(23.2488, year)), monday(10, 2), day(11, 3), day(11, 23)],
  ]);
  const own = [...days].sort();
  // Article 3 (2): a holiday on a Sunday gives the next day that is not a holiday itself.
  for (const d of own.filter((x) => weekday(x) === 0)) {
    let next = addDays(d, 1);
    while (days.has(next)) next = addDays(next, 1);
    days.add(next);
  }
  // Article 3 (3): a day between two holidays is one too.
  for (const d of own) if (own.includes(addDays(d, 2))) days.add(addDays(d, 1));
  return [...days].sort();
}
