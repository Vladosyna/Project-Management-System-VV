// D-108: the accuracy test sheet of the engineers, copied from Excel or a CSV file: one line per test, in Chinese or English
// columns. One line may carry the passages and the counts per gender and age. Nothing is guessed: a line OCS cannot read is named.
import type { SiteAccuracy } from './api.ts';
import { cells } from './device-list.ts';
import { storeMoment } from './store-time.ts';

const COLUMNS = {
  store: ['门店', 'store', 'mall'],
  place: ['点位', 'counting point', 'point', 'place'],
  sn: ['sn', 'device sn', 'serial number', '序列号', '设备序列号'],
  level: ['点位等级', '等级', 'level'],
  date: ['日期', 'date', 'test date', '测试日期'],
  from: ['开始时间', '开始', 'start', 'start time', 'from'],
  to: ['结束时间', '结束', 'end', 'end time', 'to'],
  window: ['window', 'test window', '测试时段', '时间段'],
  system: ['系统人次', '系统', 'system', 'system count', 'system (p)', 'system p'],
  manual: ['人工人次', '人工', 'manual', 'manual count', 'manual (n)', 'manual n'],
  note: ['备注', 'note', 'remark', 'remarks'],
} as const;
type Column = keyof typeof COLUMNS;
/** Left out on purpose: the number of the line, and what OCS counts itself. */
const IGNORED = ['', '序号', 'no', 'no.', '#', '准确率', 'accuracy', '是否通过', 'result', '其余指标'];
const GENDERS: Readonly<Record<string, string>> = {
  male: 'male',
  男: 'male',
  female: 'female',
  女: 'female',
};
export const AGES = ['0-6', '7-12', '13-18', '19-35', '36-55', '56+'] as const;

interface ClassCount {
  name: string;
  system: number;
  manual: number;
}
export interface SheetTest {
  readonly place: string | null;
  readonly sn?: string;
  readonly level?: 'L1' | 'L2' | 'LD';
  readonly metric: SiteAccuracy['tests'][number]['metric'];
  readonly windowFrom: string;
  readonly windowTo: string;
  readonly systemCount: number;
  readonly manualCount: number;
  readonly lowTraffic?: boolean;
  /** Summed with the test of this point before it. */
  readonly adds?: boolean;
  readonly classes?: readonly ClassCount[];
  readonly note?: string;
}
type Problem = 'place' | 'level' | 'time' | 'count';
export interface AccuracySheet {
  readonly tests: readonly SheetTest[];
  /** Line number as in the sheet, the heading being line 1. */
  readonly refused: readonly { readonly line: number; readonly problem: Problem }[];
  readonly stores: readonly string[];
  readonly unknown: readonly string[];
  readonly problem: 'empty' | 'columns' | null;
}

const tidy = (s: string) => s.trim().toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ');

/** "Male system", "19-35 manual", "女 人工": a count of one class. */
function classColumn(name: string) {
  const found = /^(.+?) ?(system|manual|系统|人工)$/.exec(tidy(name));
  if (!found?.[1]) return undefined;
  const side = found[2] === 'system' || found[2] === '系统' ? ('system' as const) : ('manual' as const);
  const gender = GENDERS[found[1]];
  if (gender) return { metric: 'gender' as const, name: gender, side };
  const age = AGES.find((a) => a === found[1]?.replace(/ /g, '').replace(/岁$/, ''));
  return age ? { metric: 'age' as const, name: age, side } : undefined;
}
const pad = (s = '') => s.padStart(2, '0');

/** 2026-12-19, 2026/12/19, or day first: 19.12.2026, 19/12/2026. The preview spells it out. */
export function sheetDay(text: string): string | undefined {
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/.exec(text);
  if (iso) return `${String(iso[1])}-${pad(iso[2])}-${pad(iso[3])}`;
  const day = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(text);
  return day ? `${String(day[3])}-${pad(day[2])}-${pad(day[1])}` : undefined;
}
export function sheetTime(text: string): string | undefined {
  const found = /^(\d{1,2}):(\d{2})(?::\d{2})?(?: ?([ap])m)?$/i.exec(text.trim());
  if (!found) return undefined;
  const half = found[3]?.toLowerCase();
  const hour = half ? (Number(found[1]) % 12) + (half === 'p' ? 12 : 0) : Number(found[1]);
  return hour > 23 || Number(found[2]) > 59 ? undefined : `${pad(String(hour))}:${String(found[2])}`;
}
/** A whole number, or undefined. */
export const readCount = (text: string | undefined) =>
  text && /^\d+$/.test(text) ? Number(text) : undefined;

export function readAccuracySheet(text: string, countryCode: string): AccuracySheet {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line, n) => ({ line, no: n + 1 }))
    .filter((l) => l.line.trim() !== '');
  const [head, ...body] = lines;
  const none = { tests: [], refused: [], stores: [], unknown: [] };
  if (!head || body.length === 0) return { ...none, problem: 'empty' };
  const separator = ['\t', ';', ','].find((s) => head.line.includes(s)) ?? '\t';
  const names = cells(head.line, separator);
  const fields = names.map((name) =>
    (Object.keys(COLUMNS) as Column[]).find((c) => (COLUMNS[c] as readonly string[]).includes(tidy(name))),
  );
  const classes = names.map(classColumn);
  const has = (c: Column) => fields.includes(c);
  const counted = (has('system') && has('manual')) || classes.some(Boolean);
  if (!has('place') || !has('date') || !((has('from') && has('to')) || has('window')) || !counted)
    return { ...none, problem: 'columns' };

  const tests: SheetTest[] = [];
  const refused: { line: number; problem: Problem }[] = [];
  const stores = new Set<string>();
  for (const { line, no } of body) {
    const values = cells(line, separator);
    const get = (c: Column) => values[fields.indexOf(c)]?.trim() ?? '';
    // A line with a number only, or a sum under the table.
    if (get('place') === '' && get('date') === '') continue;
    if (get('store')) stores.add(get('store'));
    const refuse = (problem: Problem) => refused.push({ line: no, problem });
    const [from, to] = has('from') ? [get('from'), get('to')] : get('window').split(/ ?[-–—~] ?/);
    const level = (['L1', 'L2', 'LD'] as const).find((l) => l === get('level').toUpperCase());
    const at = (time?: string) =>
      storeMoment(sheetDay(get('date')) ?? '', sheetTime(time ?? '') ?? '', countryCode);
    const [windowFrom, windowTo] = [at(from), at(to)];
    if (get('place') === '') refuse('place');
    else if (get('level') !== '' && !level) refuse('level');
    else if (!windowFrom || !windowTo || windowTo <= windowFrom) refuse('time');
    else {
      const base = {
        ...{ place: get('place'), windowFrom, windowTo },
        ...(get('sn') ? { sn: get('sn') } : {}),
        ...(level ? { level } : {}),
        ...(get('note') ? { note: get('note') } : {}),
      };
      const found: SheetTest[] = [];
      let bad = false;
      if (get('system') !== '' || get('manual') !== '') {
        const [systemCount, manualCount] = [readCount(get('system')), readCount(get('manual'))];
        if (systemCount === undefined || !manualCount) bad = true;
        // L2 counts twenty people; fewer means the whole window had fewer.
        else
          found.push({
            ...{ ...base, metric: 'traffic', systemCount, manualCount },
            ...(level === 'L2' && manualCount < 20 ? { lowTraffic: true } : {}),
          });
      }
      for (const metric of ['gender', 'age'] as const) {
        const given = classes.flatMap((c, n) =>
          c?.metric === metric && values[n]?.trim() ? [{ ...c, value: readCount(values[n].trim()) }] : [],
        );
        if (given.length === 0) continue;
        const of = (name: string, side: 'system' | 'manual') =>
          given.find((g) => g.name === name && g.side === side)?.value;
        const rows = [...new Set(given.map((g) => g.name))].map((name) => {
          return { name, system: of(name, 'system') ?? NaN, manual: of(name, 'manual') ?? NaN };
        });
        const sum = (side: 'system' | 'manual') => rows.reduce((n, r) => n + r[side], 0);
        if (rows.length < 2 || !(sum('system') >= 0) || !(sum('manual') > 0)) bad = true;
        else
          found.push({
            ...{ ...base, level: 'LD', metric, classes: rows },
            ...{ systemCount: sum('system'), manualCount: sum('manual') },
          });
      }
      if (bad || found.length === 0) refuse('count');
      else tests.push(...found);
    }
  }
  return {
    ...{ tests, refused, stores: [...stores], problem: null },
    unknown: names.filter((name, n) => !fields[n] && !classes[n] && !IGNORED.includes(tidy(name))),
  };
}

/** Several tests of one point: the last counts, these are summed, or these and the ones recorded before. */
export type Summing = 'last' | 'these' | 'all';
const pointOf = (x: SheetTest) => [(x.place ?? x.sn ?? '').toLowerCase(), x.level ?? '', x.metric].join('\n');
export const hasSeveral = (tests: readonly SheetTest[]) => new Set(tests.map(pointOf)).size < tests.length;

export function sumTests(tests: readonly SheetTest[], how: Summing): SheetTest[] {
  const seen = new Set<string>();
  return [...tests]
    .sort((a, b) => a.windowTo.localeCompare(b.windowTo))
    .map((x) => {
      const first = !seen.has(pointOf(x));
      seen.add(pointOf(x));
      return how === 'all' || (how === 'these' && !first) ? { ...x, adds: true } : x;
    });
}
