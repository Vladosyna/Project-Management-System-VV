// D-69 (3): put a store on hold, close it or open it again, on its Settings section. On hold and closed need a reason.
import { useState } from 'react';
import { Button, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import { saveSiteStatus, type SiteSummary } from '../api.ts';

const STATUSES = ['open', 'on_hold', 'closed'] as const;

export function SiteStatus(props: { site: SiteSummary; onDone: () => void }) {
  const { t } = useI18n();
  const [status, setStatus] = useState(props.site.status ?? 'open');
  const [reason, setReason] = useState(props.site.statusReason ?? '');
  const [outcome, setOutcome] = useState<'saved' | 'reason' | 'same' | 'forbidden' | 'failed' | null>(null);
  const submit = async () => {
    if (status !== 'open' && !reason.trim()) {
      setOutcome('reason');
      return;
    }
    const r = await saveSiteStatus(
      props.site.id,
      status === 'open' ? { status } : { status, reason: reason.trim() },
    ).catch(() => 'failed' as const);
    setOutcome(r === 'ok' ? 'saved' : r === 'conflict' ? 'same' : r === 'forbidden' ? 'forbidden' : 'failed');
    if (r === 'ok') props.onDone();
  };
  return (
    <Form onSubmit={submit}>
      <SelectField
        id="site-status"
        label={t('site.status')}
        value={status}
        options={STATUSES.map((value) => ({ value, label: t(`site.status.${value}`) }))}
        onChange={(e) => {
          setStatus(STATUSES.find((s) => s === e.currentTarget.value) ?? 'open');
        }}
      />
      {status === 'open' ? null : (
        <TextField
          id="site-status-reason"
          label={t('site.status.reason')}
          value={reason}
          onChange={(e) => {
            setReason(e.currentTarget.value);
          }}
        />
      )}
      <p className="ui-caption ocs-muted">{t('site.status.note')}</p>
      <Button type="submit">{t('site.status.save')}</Button>
      {outcome ? (
        <FormMessage tone={outcome === 'saved' ? 'ok' : 'error'}>
          {t(`site.status.outcome.${outcome}`)}
        </FormMessage>
      ) : null}
    </Form>
  );
}
