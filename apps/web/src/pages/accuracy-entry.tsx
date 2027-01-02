// D-108: the tests of one counting point by hand: one or several, each with its own time and counts. The last one counts, or a
// person sums them to reach the number of people. Gender and age are counted per class.
import { useState } from 'react';
import { Button, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import { AGES, sumTests, type SheetTest, type Summing } from '../accuracy-sheet.ts';
import { importAccuracyTests, type SiteAccuracy } from '../api.ts';
import { storeMoment } from '../store-time.ts';

const METRICS = ['traffic', 'people_in', 'people_out', 'gender', 'age', 'queue', 'engagement'] as const;
type Metric = (typeof METRICS)[number];
const POINT = { place: '', sn: '', level: '', note: '' };
/** Of one test: from, to, and the counts by name: `system`, `manual`, or `male system`. */
type Row = Readonly<Record<string, string>>;
type ClassName = 'male' | 'female' | (typeof AGES)[number];
const classesOf = (metric: Metric): readonly ClassName[] =>
  metric === 'gender' ? ['male', 'female'] : metric === 'age' ? AGES : [];

/** Undefined when a time or a count is missing or wrong. */
function readRow(row: Row, metric: Metric, countryCode: string) {
  const at = (key: string) =>
    storeMoment((row[key] ?? '').slice(0, 10), (row[key] ?? '').slice(11, 16), countryCode);
  const count = (key: string) => (/^\d+$/.test(row[key] ?? '') ? Number(row[key]) : NaN);
  const [windowFrom, windowTo] = [at('from'), at('to')];
  const classes = classesOf(metric).map((name) => ({
    ...{ name, system: count(`${name} system`), manual: count(`${name} manual`) },
  }));
  const sum = (side: 'system' | 'manual') =>
    classes.length > 0 ? classes.reduce((n, c) => n + c[side], 0) : count(side);
  const [systemCount, manualCount] = [sum('system'), sum('manual')];
  if (!windowFrom || !windowTo || windowTo <= windowFrom) return undefined;
  if (Number.isNaN(systemCount) || !(manualCount > 0)) return undefined;
  return { windowFrom, windowTo, systemCount, manualCount, ...(classes.length > 0 ? { classes } : {}) };
}

export function AccuracyEntry(props: {
  siteId: string;
  countryCode: string;
  sns: readonly string[];
  results: SiteAccuracy['results'];
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [point, setPoint] = useState(POINT);
  const [metric, setMetric] = useState<Metric>('traffic');
  const [rows, setRows] = useState<readonly Row[]>([{}]);
  const [summing, setSumming] = useState<Summing>('last');
  const [outcome, setOutcome] = useState<Awaited<ReturnType<typeof importAccuracyTests>> | 'failed' | null>(
    null,
  );
  const classes = classesOf(metric);
  const level = classes.length > 0 ? 'LD' : point.level;
  const name = (point.place.trim() || point.sn).toLowerCase();
  const before = props.results.find(
    (x) => x.name.toLowerCase() === name && x.metric === metric && (x.level ?? '') === level,
  );
  const choices: readonly Summing[] = ['last', ...(rows.length > 1 ? ['these' as const] : [])];
  const offered = before ? [...choices, 'all' as const] : choices;
  const chosen = offered.includes(summing) ? summing : 'last';
  const set = (key: keyof typeof POINT) => (e: { currentTarget: { value: string } }) => {
    setPoint({ ...point, [key]: e.currentTarget.value });
  };
  const field = (n: number, key: string, label: string, type = 'number') => (
    <TextField
      key={key}
      id={`ac-${key.replace(' ', '-')}-${String(n)}`}
      type={type}
      label={label}
      value={rows[n]?.[key] ?? ''}
      onChange={(e) => {
        const value = e.currentTarget.value;
        setRows(rows.map((r, i) => (i === n ? { ...r, [key]: value } : r)));
      }}
    />
  );
  const save = async () => {
    const read = rows.map((r) => readRow(r, metric, props.countryCode));
    const tests = read.flatMap((r): SheetTest[] =>
      r
        ? [
            {
              ...{ ...r, metric, place: point.place.trim() || null },
              ...(point.sn ? { sn: point.sn } : {}),
              ...(level === 'L1' || level === 'L2' || level === 'LD' ? { level } : {}),
              ...(level === 'L2' && r.manualCount < 20 ? { lowTraffic: true } : {}),
              ...(point.note.trim() ? { note: point.note.trim() } : {}),
            },
          ]
        : [],
    );
    if (name === '' || tests.length < rows.length) {
      setOutcome('invalid');
      return;
    }
    const input = { source: 'Entered by hand', tests: sumTests(tests, chosen) };
    const r = await importAccuracyTests(props.siteId, input).catch(() => 'failed' as const);
    setOutcome(r);
    if (typeof r === 'string') return;
    setPoint({ ...POINT, level: point.level });
    setRows([{}]);
    setSumming('last');
    props.onDone();
  };
  return (
    <Form onSubmit={save}>
      <TextField id="ac-place" label={t('accuracy.place')} value={point.place} onChange={set('place')} />
      <SelectField
        id="ac-sn"
        label={t('accuracy.sn')}
        value={point.sn}
        options={[{ value: '', label: '—' }, ...props.sns.map((sn) => ({ value: sn, label: sn }))]}
        onChange={set('sn')}
      />
      <SelectField
        id="ac-metric"
        label={t('accuracy.metric')}
        value={metric}
        options={METRICS.map((m) => ({ value: m, label: t(`accuracy.metric.${m}`) }))}
        onChange={(e) => {
          const picked = e.currentTarget.value;
          setMetric(METRICS.find((m) => m === picked) ?? 'traffic');
        }}
      />
      {classes.length === 0 ? (
        <SelectField
          id="ac-level"
          label={t('accuracy.level')}
          value={point.level}
          options={(['', 'L1', 'L2'] as const).map((l) => ({
            value: l,
            label: l ? t(`accuracy.level.${l}`) : '—',
          }))}
          onChange={set('level')}
        />
      ) : null}
      {rows.map((_, n) => (
        <fieldset key={n} className="ocs-stack">
          <legend>{t('accuracy.testNo', { no: String(n + 1) })}</legend>
          {field(n, 'from', t('accuracy.from'), 'datetime-local')}
          {field(n, 'to', t('accuracy.to'), 'datetime-local')}
          {(classes.length > 0 ? classes : [null]).flatMap((c) =>
            (['system', 'manual'] as const).map((side) =>
              field(
                n,
                c ? `${c} ${side}` : side,
                c ? `${t(`accuracy.class.${c}`)}: ${t(`accuracy.${side}`)}` : t(`accuracy.${side}`),
              ),
            ),
          )}
          {rows.length > 1 ? (
            <Button
              size="sm"
              variant="quiet"
              onClick={() => {
                setRows(rows.filter((__, i) => i !== n));
              }}
            >
              {t('accuracy.removeTest')}
            </Button>
          ) : null}
        </fieldset>
      ))}
      <p>
        <Button
          variant="quiet"
          onClick={() => {
            setRows([...rows, {}]);
          }}
        >
          {t('accuracy.addTest')}
        </Button>
      </p>
      {offered.length > 1 ? (
        <SelectField
          id="ac-summing"
          label={t('accuracy.summing')}
          value={chosen}
          options={offered.map((s) => ({ value: s, label: t(`accuracy.summing.${s}`) }))}
          onChange={(e) => {
            const picked = e.currentTarget.value;
            setSumming(offered.find((s) => s === picked) ?? 'last');
          }}
        />
      ) : null}
      <TextField id="ac-note" label={t('accuracy.note')} value={point.note} onChange={set('note')} />
      {outcome ? (
        <FormMessage tone={typeof outcome === 'string' ? 'error' : 'ok'}>
          {typeof outcome === 'string'
            ? t(`accuracy.outcome.${outcome}`)
            : t('accuracySheet.done', { recorded: String(outcome.recorded), known: String(outcome.known) })}
        </FormMessage>
      ) : null}
      <Button type="submit">{t('accuracy.save')}</Button>
    </Form>
  );
}
