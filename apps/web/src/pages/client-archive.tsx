// D-106: a director takes a client out of every list with its stores, or brings it back; a reason each time. Nothing is
// deleted. OCS refuses while a store of the client is still open.
import { useEffect, useState } from 'react';
import { Button, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import { loadArchivedClients, saveClientArchived, type ClientSummary } from '../api.ts';

export function ClientArchive(props: { clients: readonly ClientSummary[]; onDone: () => void }) {
  const { t } = useI18n();
  const [gone, setGone] = useState<readonly ClientSummary[]>([]);
  const [clientId, setClientId] = useState('');
  const [reason, setReason] = useState('');
  const [outcome, setOutcome] = useState<'archived' | 'restored' | 'reason' | 'conflict' | 'failed' | null>(
    null,
  );
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    loadArchivedClients().then(setGone, () => {
      setGone([]);
    });
  }, [attempt]);
  const restoring = gone.some((c) => c.id === clientId);
  const submit = async () => {
    if (!clientId || !reason.trim()) {
      setOutcome('reason');
      return;
    }
    const r = await saveClientArchived(clientId, !restoring, reason.trim()).catch(() => 'failed' as const);
    setOutcome(r === 'ok' ? (restoring ? 'restored' : 'archived') : r === 'conflict' ? 'conflict' : 'failed');
    if (r !== 'ok') return;
    setClientId('');
    setReason('');
    setAttempt((n) => n + 1);
    props.onDone();
  };
  const option = (c: ClientSummary, label: string) => ({ value: c.id, label });
  return (
    <details className="ocs-more">
      <summary>{t('clientArchive.title', { count: String(gone.length) })}</summary>
      <p className="ocs-muted">{t('clientArchive.hint')}</p>
      <Form onSubmit={submit}>
        <SelectField
          id="client-archive"
          label={t('clientArchive.client')}
          value={clientId}
          options={[
            { value: '', label: t('clientArchive.pick') },
            ...props.clients.map((c) => option(c, `${c.shortCode} — ${c.name}`)),
            ...gone.map((c) => option(c, t('clientArchive.gone', { client: `${c.shortCode} — ${c.name}` }))),
          ]}
          onChange={(e) => {
            setClientId(e.currentTarget.value);
          }}
        />
        <TextField
          id="client-archive-reason"
          label={t('clientArchive.reason')}
          value={reason}
          onChange={(e) => {
            setReason(e.currentTarget.value);
          }}
        />
        <Button type="submit">{t(restoring ? 'clientArchive.restore' : 'clientArchive.archive')}</Button>
        {outcome ? (
          <FormMessage tone={outcome === 'archived' || outcome === 'restored' ? 'ok' : 'error'}>
            {t(`clientArchive.outcome.${outcome}`)}
          </FormMessage>
        ) : null}
      </Form>
    </details>
  );
}
