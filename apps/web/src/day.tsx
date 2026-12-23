// A date in a table or a line, as people say it (D-69, design system "Words"): never the stored 2026-12-23.
import { useI18n } from '@ocs/ui';
import { dayLabel } from './dates.ts';

/** `on` is a date or a moment; without one a dash stands there. */
export function Day(props: { on: string | null | undefined }) {
  const { language } = useI18n();
  return <>{props.on ? dayLabel(props.on.slice(0, 10), language) : '—'}</>;
}
