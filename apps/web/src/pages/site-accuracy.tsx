// The store's accuracy tests (I8, D-58; CIP-L Accuracy Test Report): each counting point compared with a manual count, its
// percent, and pass or fail by what the client accepts. Record a test, take back a wrong one, set the threshold. Internal.
import { useEffect, useState } from 'react';
import {
  Button,
  DataTable,
  Form,
  FormMessage,
  LoadFailed,
  SelectField,
  StatusChip,
  TextField,
  useI18n,
} from '@ocs/ui';
import {
  archiveAccuracyTest,
  loadAccuracy,
  loadSiteDevices,
  recordAccuracyTest,
  setAccuracyThreshold,
  type SiteAccuracy as Accuracy,
} from '../api.ts';
import { storeClock, storeMoment } from '../store-time.ts';
import { AccuracyImport } from './accuracy-import.tsx';
import { DeviceLink } from './device-log.tsx';
import { loadPart } from '../load-part.ts';

const METRICS = ['traffic', 'people_in', 'people_out', 'gender', 'age', 'queue', 'engagement'] as const;
const TEST = { sn: '', metric: 'people_in', from: '', to: '', system: '', manual: '', note: '' };
const LIMIT = { metric: 'people_in', minPercent: '', sourceRef: '' };
type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';
type Change = (e: { currentTarget: { value: string } }) => void;

export function SiteAccuracy({
  siteId,
  countryCode,
  canSet,
}: {
  siteId: string;
  countryCode: string;
  canSet: boolean;
}) {
  const { t } = useI18n();
  const [data, setData] = useState<Accuracy | 'forbidden' | 'failed' | null>(null);
  const [sns, setSns] = useState<readonly string[]>([]);
  const [test, setTest] = useState(TEST);
  const [limit, setLimit] = useState(LIMIT);
  const [wrong, setWrong] = useState({ id: '', reason: '' });
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [version, setVersion] = useState(0);
  const reload = () => {
    setVersion((n) => n + 1);
  };
  useEffect(() => {
    loadAccuracy(siteId).then(setData, () => {
      setData('failed');
    });
  }, [siteId, version]);
  /** Read when the form opens: a device may have been added on this page a moment ago. */
  const loadSns = () =>
    void loadPart(loadSiteDevices(siteId), undefined).then((r) => {
      setSns((r.value ?? []).map((d) => d.sn));
    });
  if (data === null) return <p>{t('common.loading')}</p>;
  if (data === 'forbidden') return <p>{t('accuracy.noAccess')}</p>;
  if (data === 'failed') return <LoadFailed onRetry={reload} />;

  const run = async (write: () => Promise<Outcome>, after: () => void) => {
    const r = await write().catch(() => 'failed' as const);
    setOutcome(r);
    if (r !== 'ok') return;
    after();
    reload();
  };
  const metrics = METRICS.map((m) => ({ value: m, label: t(`accuracy.metric.${m}`) }));
  const setT =
    (key: keyof typeof TEST): Change =>
    (e) => {
      setTest({ ...test, [key]: e.currentTarget.value });
    };
  const setL =
    (key: keyof typeof LIMIT): Change =>
    (e) => {
      setLimit({ ...limit, [key]: e.currentTarget.value });
    };
  const field = (key: 'from' | 'to' | 'system' | 'manual' | 'note', type: string) => (
    <TextField
      id={`ac-${key}`}
      type={type}
      label={t(`accuracy.${key}`)}
      value={test[key]}
      onChange={setT(key)}
    />
  );
  const save = () => {
    const [from, to] = [test.from, test.to].map((x) =>
      storeMoment(x.slice(0, 10), x.slice(11, 16), countryCode),
    );
    const input = () => ({
      sn: test.sn,
      metric: test.metric,
      windowFrom: from,
      windowTo: to,
      systemCount: Number(test.system),
      manualCount: Number(test.manual),
      ...(test.note.trim() ? { note: test.note } : {}),
    });
    const bad = !from || !to || test.system === '';
    return run(
      () => (bad ? Promise.resolve('invalid' as const) : recordAccuracyTest(siteId, input())),
      () => {
        setTest({ ...TEST, sn: test.sn, metric: test.metric, from: test.from, to: test.to });
      },
    );
  };
  const time = (iso: string) => Object.values(storeClock(iso, countryCode)).join(' ');
  return (
    <div className="ocs-stack">
      {data.thresholds.length === 0 ? <p>{t('accuracy.noThreshold')}</p> : null}
      {data.thresholds.map((x) => (
        <p key={x.metric}>
          {t('accuracy.accepts', {
            metric: t(`accuracy.metric.${x.metric}`),
            percent: String(x.minPercent),
            source: x.sourceRef ?? '—',
          })}
        </p>
      ))}
      {data.totals.length > 0 ? (
        <ul>
          {data.totals.map((x) => (
            <li key={`${x.level ?? ''} ${x.metric}`}>
              {t('accuracy.total', {
                what: [x.level, t(`accuracy.metric.${x.metric}`)].filter(Boolean).join(' · '),
                points: String(x.points),
                percent: String(x.percent),
              })}
            </li>
          ))}
        </ul>
      ) : null}
      {data.retest.length > 0 ? (
        <FormMessage tone="error">
          {t('accuracy.retest', {
            points: data.retest.map((x) => `${x.place} (${String(x.percent)} %)`).join(', '),
          })}
        </FormMessage>
      ) : null}
      {data.tests.length === 0 ? (
        <p>{t('accuracy.none')}</p>
      ) : (
        <DataTable
          caption={t('accuracy.title')}
          rows={data.tests}
          rowId={(x) => x.id}
          columns={[
            {
              key: 'place',
              label: t('accuracy.place'),
              phone: 'title',
              render: (x) => (
                <>
                  {x.place} {x.sn ? <DeviceLink siteId={siteId} sn={x.sn} /> : null}
                </>
              ),
            },
            { key: 'level', label: t('accuracy.level'), render: (x) => x.level ?? '—' },
            { key: 'metric', label: t('accuracy.metric'), render: (x) => t(`accuracy.metric.${x.metric}`) },
            { key: 'from', label: t('accuracy.from'), render: (x) => time(x.windowFrom) },
            { key: 'to', label: t('accuracy.to'), render: (x) => time(x.windowTo) },
            { key: 'system', label: t('accuracy.system'), align: 'end', render: (x) => x.systemCount },
            { key: 'manual', label: t('accuracy.manual'), align: 'end', render: (x) => x.manualCount },
            {
              key: 'percent',
              label: t('accuracy.percent'),
              sortValue: (x) => x.percent,
              render: (x) => (
                <>
                  {x.percent} %{' '}
                  {x.verdict ? (
                    <StatusChip tone={x.verdict === 'passed' ? 'ok' : 'breach'}>
                      {t(`accuracy.verdict.${x.verdict}`)}
                    </StatusChip>
                  ) : null}
                </>
              ),
            },
            {
              key: 'wrong',
              label: t('accuracy.wrong'),
              render: (x) => (
                <Button
                  size="sm"
                  variant="quiet"
                  onClick={() => {
                    setWrong({ id: x.id, reason: '' });
                  }}
                >
                  {t('accuracy.takeBack')}
                </Button>
              ),
            },
          ]}
        />
      )}
      {wrong.id ? (
        <Form
          onSubmit={() =>
            run(
              () => archiveAccuracyTest(wrong.id, wrong.reason),
              () => {
                setWrong({ id: '', reason: '' });
              },
            )
          }
        >
          <TextField
            id="ac-reason"
            label={t('accuracy.reason')}
            value={wrong.reason}
            onChange={(e) => {
              setWrong({ ...wrong, reason: e.currentTarget.value });
            }}
          />
          <Button type="submit">{t('accuracy.takeBack')}</Button>
        </Form>
      ) : null}
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`accuracy.outcome.${outcome}`)}</FormMessage>
      ) : null}
      <details onToggle={loadSns}>
        <summary>{t('accuracySheet.title')}</summary>
        <AccuracyImport siteId={siteId} countryCode={countryCode} sns={sns} onDone={reload} />
      </details>
      <details onToggle={loadSns}>
        <summary>{t('accuracy.record')}</summary>
        <Form onSubmit={save}>
          <SelectField
            id="ac-sn"
            label={t('accuracy.sn')}
            value={test.sn}
            options={[{ value: '', label: '—' }, ...sns.map((sn) => ({ value: sn, label: sn }))]}
            onChange={setT('sn')}
          />
          <SelectField
            id="ac-metric"
            label={t('accuracy.metric')}
            value={test.metric}
            options={metrics}
            onChange={setT('metric')}
          />
          {field('from', 'datetime-local')}
          {field('to', 'datetime-local')}
          {field('system', 'number')}
          {field('manual', 'number')}
          {field('note', 'text')}
          <Button type="submit">{t('accuracy.save')}</Button>
        </Form>
      </details>
      {canSet ? (
        <details>
          <summary>{t('accuracy.setThreshold')}</summary>
          <Form
            onSubmit={() =>
              run(
                () =>
                  setAccuracyThreshold({
                    ...limit,
                    clientId: data.clientId,
                    minPercent: Number(limit.minPercent),
                  }),
                () => {
                  setLimit(LIMIT);
                },
              )
            }
          >
            <SelectField
              id="al-metric"
              label={t('accuracy.metric')}
              value={limit.metric}
              options={metrics}
              onChange={setL('metric')}
            />
            <TextField
              id="al-min"
              type="number"
              label={t('accuracy.min')}
              value={limit.minPercent}
              onChange={setL('minPercent')}
            />
            <TextField
              id="al-source"
              label={t('accuracy.source')}
              value={limit.sourceRef}
              onChange={setL('sourceRef')}
            />
            <Button type="submit">{t('accuracy.saveThreshold')}</Button>
          </Form>
        </details>
      ) : null}
    </div>
  );
}
