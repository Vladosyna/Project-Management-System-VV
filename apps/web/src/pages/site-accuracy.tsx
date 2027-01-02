// The store's accuracy tests (I8, D-58; CIP-L Accuracy Test Report): each counting point compared with a manual count, its
// percent, and pass or fail by what the client accepts. Record a test, take back a wrong one, set the threshold. Internal.
import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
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
  setAccuracyThreshold,
  setPointOut,
  type SiteAccuracy as Accuracy,
} from '../api.ts';
import { storeClock } from '../store-time.ts';
import { AccuracyEntry } from './accuracy-entry.tsx';
import { AccuracyImport } from './accuracy-import.tsx';
import { AccuracyPointsOut } from './accuracy-points-out.tsx';
import { DeviceLink } from './device-log.tsx';
import { loadPart } from '../load-part.ts';

const METRICS = ['traffic', 'people_in', 'people_out', 'gender', 'age', 'queue', 'engagement'] as const;
const LIMIT = { metric: 'people_in', minPercent: '', sourceRef: '' };
type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';
type Change = (e: { currentTarget: { value: string } }) => void;

/** What the test means for its point: the result, a part of it, or replaced by a later test. */
function TestState({ test, results }: { test: Accuracy['tests'][number]; results: Accuracy['results'] }) {
  const { t } = useI18n();
  const name = (test.place ?? test.sn ?? '').toLowerCase();
  const point = results.find(
    (r) => r.name.toLowerCase() === name && r.metric === test.metric && r.level === test.level,
  );
  if (!point?.windows.some((w) => w.from === test.windowFrom && w.to === test.windowTo))
    return <span className="ocs-muted">{t('accuracy.replaced')}</span>;
  return (
    <>
      {point.windows.length > 1
        ? `${t('accuracy.summed', { percent: String(point.percent), tests: String(point.windows.length) })} `
        : null}
      {point.verdict ? (
        <StatusChip tone={point.verdict === 'passed' ? 'ok' : 'breach'}>
          {t(`accuracy.verdict.${point.verdict}`)}
        </StatusChip>
      ) : null}
    </>
  );
}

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
  const setL =
    (key: keyof typeof LIMIT): Change =>
    (e) => {
      setLimit({ ...limit, [key]: e.currentTarget.value });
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
      {data.tests.length > 0 ? (
        <p>
          <Link to="/accuracy-report/$siteId" params={{ siteId }}>
            {t('accuracyReport.open')}
          </Link>
        </p>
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
            {
              key: 'window',
              label: t('accuracy.window'),
              render: (x) => `${time(x.windowFrom)}–${storeClock(x.windowTo, countryCode).time}`,
            },
            { key: 'system', label: t('accuracy.system'), align: 'end', render: (x) => x.systemCount },
            { key: 'manual', label: t('accuracy.manual'), align: 'end', render: (x) => x.manualCount },
            {
              key: 'percent',
              label: t('accuracy.percent'),
              sortValue: (x) => x.percent,
              render: (x) => (
                <>
                  {x.percent} % <TestState test={x} results={data.results} />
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
      <AccuracyPointsOut
        points={data.notInOperation}
        onSet={async (place, reason) => {
          const r = await setPointOut(siteId, place, reason).catch(() => 'failed' as const);
          setOutcome(r);
          if (r === 'ok') reload();
          return r === 'ok';
        }}
      />
      <details onToggle={loadSns}>
        <summary>{t('accuracy.record')}</summary>
        <AccuracyEntry
          siteId={siteId}
          countryCode={countryCode}
          sns={sns}
          results={data.results}
          onDone={reload}
        />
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
