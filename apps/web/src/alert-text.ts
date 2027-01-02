// The words of an automatic alert (visual audit of 25 Dec, step 2). The worker stores one English line that repeats the
// Project ID and the rule; a person reads the sentence of the rule in their own language. A line whose facts are part of
// the sentence (serial numbers, missing items) keeps its stored text, without the ID and the rule.
import type { useI18n } from '@ocs/ui';
import type { Language, MessageKey } from '@ocs/i18n';
import { dayLabel } from './dates.ts';

type T = ReturnType<typeof useI18n>['t'];

/** The whole sentence is the rule's. */
const FIXED = [
  'R3',
  'R5',
  'R7',
  'R10',
  'R13',
  'R14',
  'R24',
  'R25',
  'R26',
  'R27',
  'R34',
  'R40',
  'R46',
  'R50',
  'R58',
];
/** The rule's sentence with the installation day. */
const DATED = ['R4', 'R8', 'R9', 'R32', 'R55', 'R56', 'R57'];
/** The rule's sentence about one case, task or letter. */
const ABOUT = ['R17', 'R18', 'R19', 'R20', 'R30'];

/** Alerts with facts of their own: the sentence, and where its facts stand in the stored line. */
const FACTS: readonly { on: string; line: RegExp; key: MessageKey }[] = [
  { on: 'R31', line: /^installation (?<date>\S+), .*?evidence: (?<list>.+) — /, key: 'alert.R31' },
  {
    on: 'R41',
    line: /^client PO (?<po>.+?) exceeded \((?:calculated (?<calculated>[^,)]+))?(?:, )?(?:quoted (?<quoted>[^,)]+))?\)/,
    key: 'alert.R41',
  },
  {
    on: 'R53',
    line: /^installation (?<date>\S+), .*?\((?<days>\d+) days before\) — still open: (?<list>.+)$/,
    key: 'alert.R53.open',
  },
  {
    on: 'R53',
    line: /^installation (?<date>\S+), .*?\((?<days>\d+) days before\) — no /,
    key: 'alert.R53.none',
  },
  {
    on: 'R53',
    line: /^installation (?<date>\S+), .*?\((?<days>\d+) days before\) — every /,
    key: 'alert.R53.settled',
  },
  {
    on: 'R54',
    line: /^the site card came back (?<date>\S+), .*? — still missing: (?<list>.+)$/,
    key: 'alert.R54.missing',
  },
  { on: 'R54', line: /^the site card came back (?<date>\S+), .*? — no /, key: 'alert.R54.none' },
  { on: 'R54', line: /^the site card came back (?<date>\S+), .*? — every /, key: 'alert.R54.answered' },
  { on: 'R44', line: /^installation (?<date>\S+), short (?<list>.+)$/, key: 'alert.R44' },
  {
    on: 'SETUP',
    line: /^not set up on the device platform — (?<gaps>.+?)(?:\. Set it up.*)?$/,
    key: 'alert.setup',
  },
];
const GAPS: Readonly<Record<string, MessageKey>> = {
  'no entrance': 'alert.setup.entrance',
  'no camera on an entrance or a zone': 'alert.setup.cameras',
};
function factsText(t: T, language: Language, on: string, stored: string): string | null {
  for (const f of FACTS) {
    const found = f.on === on ? f.line.exec(stored)?.groups : undefined;
    if (!found) continue;
    const { date = '', list = '', po = '', calculated, quoted, gaps = '', days = '' } = found;
    const sums = [
      ...(calculated ? [t('alert.R41.calculated', { sum: calculated })] : []),
      ...(quoted ? [t('alert.R41.quoted', { sum: quoted })] : []),
    ].join(', ');
    const missing = gaps.split('; ').map((g) => {
      const known = GAPS[g];
      return known ? t(known) : t('alert.setup.some', { list: g.slice(g.indexOf(': ') + 2) });
    });
    return t(f.key, {
      date: date && dayLabel(date, language),
      list,
      po,
      days,
      sums,
      gaps: missing.join(language === 'zh' ? '；' : '; '),
    });
  }
  return null;
}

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
  if (a.source.ref?.startsWith('CLOSED:')) return t('alert.closed');
  if (rule && FIXED.includes(rule)) return t(`alert.${rule}` as MessageKey);
  const day = /\d{4}-\d\d-\d\d/.exec(stored)?.[0];
  if (rule && DATED.includes(rule) && day)
    return t(`alert.${rule}` as MessageKey, { date: dayLabel(day, language) });
  const facts = factsText(t, language, a.source.ref?.split(':')[0] ?? '', stored);
  if (facts !== null) return facts;
  const cut = stored.lastIndexOf(': ');
  if (rule && ABOUT.includes(rule) && cut > 0)
    return t(`alert.${rule}` as MessageKey, { what: stored.slice(0, cut) });
  return stored.charAt(0).toUpperCase() + stored.slice(1);
}
