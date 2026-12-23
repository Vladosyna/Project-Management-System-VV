// /sites/$siteId/devices/$sn — D-76: the page of one device. Its log grows with every visit: what was calibrated, tested or
// seen, when and by whom, with the photos and files taken then; below, its accuracy tests. Internal.
import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import {
  Button,
  Card,
  DataTable,
  Form,
  FormMessage,
  LoadFailed,
  PageHeader,
  SelectField,
  StatusChip,
  TextArea,
  TextField,
  useI18n,
} from '@ocs/ui';
import { addDeviceRecord, loadDeviceLog, takeBackDeviceRecord, type DeviceLog } from '../api.ts';
import { withBase } from '../base-path.ts';
import { DeviceRecordFiles } from './device-record-files.tsx';

const KINDS = ['calibration', 'accuracy', 'observation'] as const;
/** Now, as a datetime-local field writes it. */
const localNow = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const EMPTY = { kind: 'calibration', note: '' };
type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';

export function DeviceLogPage({ siteId, sn, canWrite }: { siteId: string; sn: string; canWrite: boolean }) {
  const { t, language } = useI18n();
  const [log, setLog] = useState<DeviceLog | 'forbidden' | 'missing' | 'failed' | null>(null);
  const [entry, setEntry] = useState({ ...EMPTY, at: localNow() });
  const [wrong, setWrong] = useState({ id: '', reason: '' });
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [version, setVersion] = useState(0);
  const reload = () => {
    setVersion((n) => n + 1);
  };
  useEffect(() => {
    loadDeviceLog(siteId, sn).then(setLog, () => {
      setLog('failed');
    });
  }, [siteId, sn, version]);
  if (log === null) return <p>{t('common.loading')}</p>;
  if (log === 'forbidden') return <p>{t('deviceLog.noAccess')}</p>;
  if (log === 'missing') return <p>{t('deviceLog.missing')}</p>;
  if (log === 'failed') return <LoadFailed onRetry={reload} />;

  const run = async (write: () => Promise<Outcome>, after: () => void) => {
    const r = await write().catch(() => 'failed' as const);
    setOutcome(r);
    if (r !== 'ok') return;
    after();
    reload();
  };
  const add = () => {
    const at = new Date(entry.at);
    const input = { sn: log.sn, kind: entry.kind, note: entry.note };
    return run(
      () =>
        Number.isNaN(at.getTime())
          ? Promise.resolve('invalid' as const)
          : addDeviceRecord(siteId, { ...input, happenedAt: at.toISOString() }),
      () => {
        setEntry({ ...EMPTY, at: localNow() });
      },
    );
  };
  const time = (iso: string) =>
    new Date(iso).toLocaleString(language, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <div className="ocs-stack">
      <PageHeader eyebrow={log.projectId} title={log.sn} />
      <Link to="/sites/$siteId/$tab" params={{ siteId, tab: 'technical' }}>
        {t('deviceLog.back')}
      </Link>
      <Card title={t('deviceLog.title')} titleId="device-log">
        <div className="ocs-stack">
          {canWrite ? (
            <Form onSubmit={add}>
              <SelectField
                id="dl-kind"
                label={t('deviceLog.kind')}
                value={entry.kind}
                options={KINDS.map((k) => ({ value: k, label: t(`deviceLog.kind.${k}`) }))}
                onChange={(e) => {
                  setEntry({ ...entry, kind: e.currentTarget.value });
                }}
              />
              <TextField
                id="dl-at"
                type="datetime-local"
                label={t('deviceLog.at')}
                value={entry.at}
                onChange={(e) => {
                  setEntry({ ...entry, at: e.currentTarget.value });
                }}
              />
              <TextArea
                id="dl-note"
                label={t('deviceLog.note')}
                value={entry.note}
                onChange={(e) => {
                  setEntry({ ...entry, note: e.currentTarget.value });
                }}
              />
              <Button type="submit">{t('deviceLog.add')}</Button>
            </Form>
          ) : null}
          {outcome ? (
            <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
              {t(`deviceLog.outcome.${outcome}`)}
            </FormMessage>
          ) : null}
          {log.records.length === 0 ? <p>{t('deviceLog.none')}</p> : null}
          <ul className="ocs-device-log">
            {log.records.map((r) => (
              <li key={r.id}>
                <p>
                  <strong>{t(`deviceLog.kind.${r.kind}`)}</strong> · {time(r.happenedAt)} ·{' '}
                  {r.recordedBy ?? '—'}
                  {r.projectId === log.projectId ? null : ` · ${r.projectId}`}
                </p>
                <p className="ocs-device-log__note">{r.note}</p>
                <DeviceRecordFiles
                  siteId={siteId}
                  recordId={r.id}
                  files={r.files}
                  canAttach={canWrite && r.projectId === log.projectId}
                  onDone={reload}
                />
                {!canWrite ? null : wrong.id === r.id ? (
                  <Form
                    onSubmit={() =>
                      run(
                        () => takeBackDeviceRecord(r.id, wrong.reason),
                        () => {
                          setWrong({ id: '', reason: '' });
                        },
                      )
                    }
                  >
                    <TextField
                      id="dl-reason"
                      label={t('accuracy.reason')}
                      value={wrong.reason}
                      onChange={(e) => {
                        setWrong({ ...wrong, reason: e.currentTarget.value });
                      }}
                    />
                    <Button type="submit">{t('accuracy.takeBack')}</Button>
                  </Form>
                ) : (
                  <Button
                    size="sm"
                    variant="quiet"
                    onClick={() => {
                      setWrong({ id: r.id, reason: '' });
                    }}
                  >
                    {t('accuracy.takeBack')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </Card>
      <Card title={t('accuracy.title')} titleId="device-accuracy">
        {log.tests.length === 0 ? (
          <p>{t('deviceLog.noTests')}</p>
        ) : (
          <DataTable
            caption={t('accuracy.title')}
            rows={log.tests}
            rowId={(x) => x.id}
            columns={[
              {
                key: 'metric',
                label: t('accuracy.metric'),
                phone: 'title',
                render: (x) => t(`accuracy.metric.${x.metric}`),
              },
              { key: 'from', label: t('accuracy.from'), render: (x) => time(x.windowFrom) },
              { key: 'to', label: t('accuracy.to'), render: (x) => time(x.windowTo) },
              {
                key: 'percent',
                label: t('accuracy.percent'),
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
            ]}
          />
        )}
      </Card>
    </div>
  );
}

/** The device's serial number as a link to its page. */
export function DeviceLink({ siteId, sn }: { siteId: string; sn: string }) {
  return <a href={withBase(`/sites/${siteId}/devices/${encodeURIComponent(sn)}`)}>{sn}</a>;
}
