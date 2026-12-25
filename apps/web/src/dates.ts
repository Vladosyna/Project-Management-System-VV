// Dates as people say them (D-69, design system "Words"): weekday and no year when the year is this one or the date is
// within three months; the year otherwise.
import type { Language } from '@ocs/i18n';

const NEAR_MS = 92 * 86_400_000;

export function dayLabel(date: string, language: Language, today = new Date()): string {
  const day = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return date;
  const near =
    day.getUTCFullYear() === today.getUTCFullYear() || Math.abs(day.getTime() - today.getTime()) < NEAR_MS;
  return new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(near ? {} : { year: 'numeric' }),
  })
    .format(day)
    .replace(',', '');
}

/** A text with its dates as people say them: only a word that is a date, never a part of a reference. */
export const datesInWords = (text: string, language: Language): string =>
  text
    .split(' ')
    .map((w) => (/^\d{4}-\d{2}-\d{2}$/.test(w) ? dayLabel(w, language) : w))
    .join(' ');

/** A moment, to the minute, in the time of the person who reads it. */
export function momentLabel(iso: string, language: Language): string {
  const at = new Date(iso);
  const local = new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString();
  return `${dayLabel(local.slice(0, 10), language)} ${local.slice(11, 16)}`;
}

/** The country's name in the language of the screen; the code itself when it is not known. */
export function countryName(code: string, language: Language): string {
  return new Intl.DisplayNames([language === 'zh' ? 'zh-CN' : 'en'], { type: 'region' }).of(code) ?? code;
}
