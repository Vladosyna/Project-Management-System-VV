// Technical tab — a store's calibration (R3, R10, R11; D-34 C2): asked for, access opened for some hours, done. Without an
// approved DPIA only the request is kept. Never a password or a link to the client's network (rule 6). Internal.
// D-98: hours of access only where the client approves; a large site (L) is recorded shop by shop.
import { useEffect, useState } from 'react';
import { Button, Form, FormMessage, LoadFailed, StatusChip, TextField, useI18n } from '@ocs/ui';
import { loadCalibration, writeCalibration, type SiteCalibration as Calibration } from '../api.ts';
import { FormButton } from '../form-button.tsx';
import { dayLabel } from '../dates.ts';

type Outcome = Awaited<ReturnType<typeof writeCalibration>> | 'failed';
const EMPTY = { date: '', ref: '', from: '', hours: '48', done: '', result: '', reason: '', part: '' };

export function SiteCalibration({ siteId, canWrite }: { siteId: string; canWrite: boolean }) {
  const { t, language } = useI18n();
  const [data, setData] = useState<Calibration | 'forbidden' | 'failed' | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [moreToCome, setMoreToCome] = useState(true);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [version, setVersion] = useState(0);
  const reload = () => {
    setVersion((n) => n + 1);
  };
  useEffect(() => {
    loadCalibration(siteId).then(setData, () => {
      setData('failed');
    });
  }, [siteId, version]);
  if (data === null) return <p>{t('common.loading')}</p>;
  if (data === 'forbidden') return <p>{t('calibration.noAccess')}</p>;
  if (data === 'failed') return <LoadFailed onRetry={reload} />;

  const run = async (step: 'request' | 'access' | 'complete' | 'withdraw', input: object) => {
    const r = await writeCalibration(siteId, step, { ...input }).catch(() => 'failed' as const);
    setOutcome(r);
    if (r !== 'ok') return;
    setForm(EMPTY);
    reload();
  };
  const field = (key: keyof typeof EMPTY, type = 'text') => (
    <TextField
      id={`calibration-${key}`}
      type={type}
      label={t(`calibration.${key}`)}
      value={form[key]}
      onChange={(e) => {
        setForm({ ...form, [key]: e.currentTarget.value });
      }}
    />
  );
  const at = (iso: string) =>
    new Date(iso).toLocaleString(language, { dateStyle: 'medium', timeStyle: 'short' });
  const { running, approvalNeeded, byParts, partsUnderWay } = data;
  /** Left empty for the whole site. */
  const part = form.part.trim() ? { part: form.part.trim() } : {};
  const partField = byParts ? field('part') : null;
  const allowed = canWrite && data.dpiaApproved;
  return (
    <>
      <p>
        <StatusChip tone={data.dpiaApproved ? 'ok' : 'wait'}>
          {t(data.dpiaApproved ? 'calibration.dpia.yes' : 'calibration.dpia.no')}
        </StatusChip>
      </p>
      {running ? (
        <p>
          {t('calibration.requested', {
            date: dayLabel(running.requestedOn, language),
            ref: running.requestRef,
          })}{' '}
          {running.accessFrom && running.accessUntil
            ? t('calibration.window', { from: at(running.accessFrom), until: at(running.accessUntil) })
            : approvalNeeded
              ? t('calibration.noWindow')
              : null}
        </p>
      ) : null}
      <p className="ocs-muted">
        {t(
          byParts
            ? 'calibration.byParts'
            : approvalNeeded
              ? 'calibration.approval.yes'
              : 'calibration.approval.no',
        )}
      </p>
      {partsUnderWay.length > 0 ? (
        <p>{t('calibration.partsUnderWay', { parts: partsUnderWay.map((p) => p.part ?? '').join(', ') })}</p>
      ) : null}
      {data.done.length > 0 ? (
        <ul>
          {data.done.map((d) => (
            <li key={d.id}>
              {d.part ? `${d.part}. ` : ''}
              {t('calibration.doneOn', { date: dayLabel(d.doneOn ?? '', language), result: d.result ?? '' })}
            </li>
          ))}
        </ul>
      ) : running || partsUnderWay.length > 0 ? null : (
        <p>{t('calibration.none')}</p>
      )}
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
          {t(`calibration.outcome.${outcome}`)}
        </FormMessage>
      ) : null}
      <div className="ocs-stack">
        {canWrite && (!running || byParts) ? (
          <FormButton label={t('calibration.request.open')}>
            {() => (
              <Form
                onSubmit={() =>
                  run('request', {
                    ...part,
                    requestedOn: form.date,
                    ...(form.ref.trim() ? { requestRef: form.ref.trim() } : {}),
                  })
                }
              >
                {partField}
                {field('date', 'date')}
                {field('ref')}
                <Button type="submit" disabled={!form.date || (approvalNeeded && form.ref.trim().length < 3)}>
                  {t('calibration.request')}
                </Button>
              </Form>
            )}
          </FormButton>
        ) : null}
        {running && allowed && (approvalNeeded || running.accessFrom) ? (
          <FormButton label={t('calibration.access.open')}>
            {() => (
              <Form
                onSubmit={() =>
                  run('access', { from: new Date(form.from).toISOString(), hours: Number(form.hours) })
                }
              >
                {field('from', 'datetime-local')}
                {field('hours', 'number')}
                <Button type="submit" variant="secondary" disabled={!form.from || !form.hours}>
                  {t('calibration.access')}
                </Button>
              </Form>
            )}
          </FormButton>
        ) : null}
        {allowed && (!approvalNeeded || running?.accessFrom) ? (
          <FormButton label={t('calibration.complete.open')}>
            {() => (
              <Form
                onSubmit={() =>
                  run('complete', {
                    ...part,
                    doneOn: form.done,
                    result: form.result,
                    ...(form.part.trim() ? { moreToCome } : {}),
                  })
                }
              >
                {partField}
                {field('done', 'date')}
                {field('result')}
                {byParts && form.part.trim() ? (
                  <label className="ocs-row">
                    <input
                      type="checkbox"
                      checked={moreToCome}
                      onChange={(e) => {
                        setMoreToCome(e.currentTarget.checked);
                      }}
                    />
                    {t('calibration.moreToCome')}
                  </label>
                ) : null}
                <Button type="submit" disabled={!form.done || form.result.trim().length < 3}>
                  {t('calibration.complete')}
                </Button>
              </Form>
            )}
          </FormButton>
        ) : null}
        {(running ?? partsUnderWay[0]) && canWrite ? (
          <FormButton label={t('calibration.withdraw.open')}>
            {() => (
              <Form onSubmit={() => run('withdraw', { ...part, reason: form.reason })}>
                {partField}
                {field('reason')}
                <Button type="submit" variant="quiet" disabled={form.reason.trim().length < 3}>
                  {t('calibration.withdraw')}
                </Button>
              </Form>
            )}
          </FormButton>
        ) : null}
      </div>
    </>
  );
}
