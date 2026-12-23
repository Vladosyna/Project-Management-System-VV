// The store's letter of commitment (I3, D-58; SOP-DEL-01 §8 C2): work goes on without the client PO until a date. A PM asks,
// the sponsor accepts, either withdraws with a reason. Internal.
import { useEffect, useState } from 'react';
import { Button, Form, FormMessage, LoadFailed, StatusChip, TextField, useI18n } from '@ocs/ui';
import { changePoLetter, loadPoLetter, type PoLetter } from '../api.ts';
import { dayLabel } from '../dates.ts';

type Outcome = Awaited<ReturnType<typeof changePoLetter>> | 'failed';

export function SitePoLetter({ siteId, roles }: { siteId: string; roles: readonly string[] }) {
  const { t, language } = useI18n();
  const [letter, setLetter] = useState<PoLetter | 'none' | 'forbidden' | 'failed' | null>(null);
  const [form, setForm] = useState({ letterRef: '', poDue: '' });
  const [reason, setReason] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [version, setVersion] = useState(0);
  const reload = () => {
    setVersion((n) => n + 1);
  };
  useEffect(() => {
    loadPoLetter(siteId).then(setLetter, () => {
      setLetter('failed');
    });
  }, [siteId, version]);
  if (letter === null) return <p>{t('common.loading')}</p>;
  if (letter === 'forbidden') return <p>{t('poLetter.noAccess')}</p>;
  if (letter === 'failed') return <LoadFailed onRetry={reload} />;
  const can = (...allowed: string[]) => roles.some((r) => allowed.includes(r));
  const run = async (what: 'request' | 'approve' | 'withdraw', input: Record<string, string>) => {
    const r = await changePoLetter(siteId, what, input).catch(() => 'failed' as const);
    setOutcome(r);
    if (r !== 'ok') return;
    setForm({ letterRef: '', poDue: '' });
    setReason('');
    reload();
  };
  return (
    <div className="ocs-stack">
      <p>{t('poLetter.intro')}</p>
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`poLetter.outcome.${outcome}`)}</FormMessage>
      ) : null}
      {letter === 'none' ? (
        <>
          <p>{t('poLetter.none')}</p>
          {can('director', 'pm', 'sales') ? (
            <Form onSubmit={() => run('request', form)}>
              <TextField
                id="pl-ref"
                label={t('poLetter.ref')}
                value={form.letterRef}
                onChange={(e) => {
                  setForm({ ...form, letterRef: e.currentTarget.value });
                }}
              />
              <TextField
                id="pl-due"
                type="date"
                label={t('poLetter.due')}
                value={form.poDue}
                onChange={(e) => {
                  setForm({ ...form, poDue: e.currentTarget.value });
                }}
              />
              <Button type="submit">{t('poLetter.ask')}</Button>
            </Form>
          ) : null}
        </>
      ) : (
        <>
          <p>
            <StatusChip tone={letter.approvedAt ? 'ok' : 'wait'}>
              {t(letter.approvedAt ? 'poLetter.accepted' : 'poLetter.waiting')}
            </StatusChip>{' '}
            {letter.letterRef} · {t('poLetter.dueOn', { day: dayLabel(letter.poDue, language) })}
          </p>
          {!letter.approvedAt && can('sponsor') ? (
            <Button onClick={() => void run('approve', {})}>{t('poLetter.accept')}</Button>
          ) : null}
          {can('director', 'pm', 'sponsor') ? (
            <Form onSubmit={() => run('withdraw', { reason })}>
              <TextField
                id="pl-reason"
                label={t('poLetter.reason')}
                value={reason}
                onChange={(e) => {
                  setReason(e.currentTarget.value);
                }}
              />
              <Button type="submit" variant="quiet">
                {t('poLetter.withdraw')}
              </Button>
            </Form>
          ) : null}
        </>
      )}
    </div>
  );
}
