// The words of an automatic alert (visual audit of 25 Dec, step 2). The worker stores one English line that repeats the
// Project ID and the rule; a person reads the sentence of the rule in their own language. A line whose facts are part of
// the sentence (serial numbers, missing items) keeps its stored text, without the ID and the rule.
import type { useI18n } from '@ocs/ui';
import type { Language, MessageKey } from '@ocs/i18n';
import { dayLabel } from './dates.ts';

type T = ReturnType<typeof useI18n>['t'];

/** The whole sentence is the rule's. */
const FIXED = ['R3', 'R5', 'R7', 'R10', 'R13', 'R14', 'R24', 'R25', 'R26', 'R27', 'R34', 'R40', 'R46', 'R50'];
/** The rule's sentence with the installation day. */
const DATED = ['R4', 'R8', 'R9', 'R32'];
/** The rule's sentence about one case, task or letter. */
const ABOUT = ['R17', 'R18', 'R19', 'R20', 'R30'];

/** The rule of an alert that reads the same for every store, so many of them can be one line. */
export const sameWords = (source: Parameters<typeof ruleOf>[0]): string | null => {
  const rule = ruleOf(source);
  return rule && FIXED.includes(rule) ? rule : null;
};

/** "R50" of "R50:<store>"; null for what no rule of domain/rules.md raised. */
export function ruleOf(source: { readonly kind: string; readonly ref: string | null }): string | null {
  const rule = source.ref?.split(':')[0] ?? '';
  return source.kind === 'alert' && /^R\d{1,2}$/.test(rule) ? rule : null;
}

export function alertText(
  t: T,
  language: Language,
  a: {
    readonly title: string;
    readonly projectId?: string | null;
    readonly source: { readonly kind: string; readonly ref: string | null };
  },
): string {
  if (a.source.kind !== 'alert') return a.title;
  const rule = ruleOf(a.source);
  const own = a.projectId ? `${a.projectId}: ` : '';
  const told = (own && a.title.startsWith(own) ? a.title.slice(own.length) : a.title).trim();
  const end = rule ? ` (${rule})` : '';
  const stored = end && told.endsWith(end) ? told.slice(0, -end.length) : told;
  if (rule && FIXED.includes(rule)) return t(`alert.${rule}` as MessageKey);
  const day = /\d{4}-\d\d-\d\d/.exec(stored)?.[0];
  if (rule && DATED.includes(rule) && day)
    return t(`alert.${rule}` as MessageKey, { date: dayLabel(day, language) });
  const cut = stored.lastIndexOf(': ');
  if (rule && ABOUT.includes(rule) && cut > 0)
    return t(`alert.${rule}` as MessageKey, { what: stored.slice(0, cut) });
  return stored.charAt(0).toUpperCase() + stored.slice(1);
}
