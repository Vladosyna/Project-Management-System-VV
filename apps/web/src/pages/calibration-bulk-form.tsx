// Projects → Waiting for calibration (Vlad, 25 Dec): one step for the ticked stores. Asked for (with the message), approved by
// the client from a time and for some hours, or calibrated. Never a password (rule 6).
import { useState } from 'react';
import { Button, Form, FormMessage, TextField, useI18n } from '@ocs/ui';
import { writeCalibration } from '../api.ts';
import { recordCalibration, type CalibrationStep } from '../calibration-view.ts';
import type { MarkedStore } from '../mark-installed.ts';

export function CalibrationBulkForm(props: {
  step: CalibrationStep;
  stores: readonly MarkedStore[];
  today: string;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const { step } = props;
  /** Kept as they were when the panel opened: a store leaves the list once it is recorded. */
  const [stores] = useState(props.stores);
  const [form, setForm] = useState({
    date: props.today,
    ref: '',
    from: '',
    hours: '48',
    done: props.today,
    result: t('calibration.bulk.result'),
  });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ done: number; refused: string[] } | null>(null);
  const field = (key: keyof typeof form, type = 'text') => (
    <TextField
      id={`calibration-bulk-${key}`}
      type={type}
      {...(type === 'date' ? { max: props.today } : {})}
      label={t(`calibration.${key}`)}
      value={form[key]}
      onChange={(e) => {
        setForm({ ...form, [key]: e.currentTarget.value });
      }}
    />
  );
  const ready = {
    request: form.date !== '' && form.ref.trim().length >= 3,
    access: form.from !== '' && Number(form.hours) >= 1,
    complete: form.done !== '' && form.result.trim().length >= 3,
  }[step];
  const submit = async () => {
    setBusy(true);
    const input = {
      request: () => ({ requestedOn: form.date, requestRef: form.ref.trim() }),
      access: () => ({ from: new Date(form.from).toISOString(), hours: Number(form.hours) }),
      complete: () => ({ doneOn: form.done, result: form.result.trim() }),
    }[step]();
    setResult(await recordCalibration(stores, step, input, writeCalibration));
    setBusy(false);
    props.onDone();
  };
  return (
    <>
      <p>{t(`calibration.bulk.intro.${step}`)}</p>
      <p className="ui-code">{stores.map((s) => s.projectId).join(', ')}</p>
      {result ? (
        <FormMessage tone={result.refused.length > 0 ? 'error' : 'ok'}>
          {t('projects.installed.done', { count: String(result.done) })}{' '}
          {result.refused.length > 0
            ? t('projects.installed.refused', { stores: result.refused.join(', ') })
            : null}
        </FormMessage>
      ) : (
        <Form onSubmit={submit}>
          {step === 'request' ? (
            <>
              {field('date', 'date')}
              {field('ref')}
            </>
          ) : step === 'access' ? (
            <>
              {field('from', 'datetime-local')}
              {field('hours', 'number')}
            </>
          ) : (
            <>
              {field('done', 'date')}
              {field('result')}
            </>
          )}
          <Button type="submit" disabled={busy || !ready}>
            {t(`calibration.bulk.${step}`, { count: String(stores.length) })}
          </Button>
        </Form>
      )}
    </>
  );
}
