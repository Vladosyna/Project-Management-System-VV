// A record's label comes from the database as "client_po PO-1 2026-12-23 …". On the screen its codes are words and its
// dates are dates (visual audit of 25 Dec, step 4). A reference stays as it is written.
import type { useI18n } from '@ocs/ui';
import { dayLabel } from './dates.ts';

const KINDS = ['client_quote', 'client_po', 'dpia', 'client_invoice', 'price_list'] as const;
const STATUSES = ['received', 'pending', 'approved', 'rejected', 'issued', 'paid'] as const;

export function recordWords(i18n: Pick<ReturnType<typeof useI18n>, 't' | 'language'>, label: string): string {
  const { t, language } = i18n;
  return label
    .split(' ')
    .map((word) => {
      const kind = KINDS.find((k) => k === word);
      if (kind) return t(`commercial.kind.${kind}`);
      const status = STATUSES.find((s) => s === word);
      if (status) return t(`commercial.status.${status}`).toLowerCase();
      return /^\d{4}-\d{2}-\d{2}$/.test(word) ? dayLabel(word, language) : word;
    })
    .join(' ');
}

/** A state of the platform's tickets: "IN_PROGRESS" as "In progress"; the words of the platform, not ours. */
export function platformWord(code: string): string {
  const words = code.replaceAll('_', ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
