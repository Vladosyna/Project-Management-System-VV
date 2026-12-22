// MI-5 (D-37 decision 1): the market proposes a store that is missing from its list, and sees what became of it. A person
// at Vionvision creates the store; until then it has no form.
import { useState } from 'react';
import { Button, Card, Form, FormMessage, StatusChip, TextField, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import { proposeMarketStore, type ProposedStore } from '../market-page.ts';

const EMPTY = { name: '', cityName: '', address: '', openingOn: '', note: '' };
const FIELDS = ['name', 'cityName', 'address', 'openingOn', 'note'] as const;

export function AddStore(props: {
  proposed: readonly ProposedStore[];
  onDone: () => void;
  onSignedOut: () => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [entry, setEntry] = useState(EMPTY);
  const [error, setError] = useState<MessageKey | null>(null);
  const [pending, setPending] = useState(false);
  const send = async () => {
    if (pending) return;
    setPending(true);
    const r = await proposeMarketStore(entry).catch(() => 'failed' as const);
    setPending(false);
    if (r === 'signed_out') props.onSignedOut();
    else if (r === 'ok') {
      setEntry(EMPTY);
      setError(null);
      setOpen(false);
      props.onDone();
    } else setError(`market.add.${r}`);
  };
  return (
    <Card title={t('market.add.title')} titleId="market-add">
      {props.proposed.length > 0 ? (
        <ul className="ocs-facts" aria-label={t('market.add.proposed')}>
          {props.proposed.map((p) => (
            <li key={p.id}>
              {p.name} · {p.city}{' '}
              <StatusChip tone={p.status === 'open' ? 'wait' : 'breach'}>
                {t(p.status === 'open' ? 'market.add.waiting' : 'market.add.refused')}
              </StatusChip>{' '}
              {p.reason}
            </li>
          ))}
        </ul>
      ) : null}
      {open ? (
        <Form onSubmit={send}>
          {FIELDS.map((key) => (
            <TextField
              key={key}
              id={`market-add-${key}`}
              label={t(`market.add.${key}`)}
              type={key === 'openingOn' ? 'date' : 'text'}
              value={entry[key]}
              onChange={(e) => {
                const { value } = e.currentTarget;
                setEntry((x) => ({ ...x, [key]: value }));
              }}
            />
          ))}
          {error ? <FormMessage tone="error">{t(error)}</FormMessage> : null}
          <Button
            type="submit"
            disabled={pending || entry.name.trim() === '' || entry.cityName.trim() === ''}
          >
            {t('market.add.send')}
          </Button>
        </Form>
      ) : (
        <>
          <p>{t('market.add.intro')}</p>
          <div>
            <Button
              onClick={() => {
                setOpen(true);
              }}
            >
              {t('market.add.open')}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
