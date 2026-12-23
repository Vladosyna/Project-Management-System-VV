// MI-5 (D-37 decision 1): one store a market proposed, on Decisions → Records to confirm. The person checks what the
// market wrote, adds the city code and the standard and creates the store, or refuses with a reason the market reads.
import { useState } from 'react';
import { Button, CheckboxGroup, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import { countryName } from '../dates.ts';
import { decideStoreProposal, loadStoreProposals, type StoreProposal } from '../store-proposals.ts';
import { dayLabel } from '../dates.ts';

export function StoreProposalReview(props: { proposalId: string; label: string; onDone: () => void }) {
  const { t, language } = useI18n();
  const [p, setP] = useState<StoreProposal | null>(null);
  const [mode, setMode] = useState<'accept' | 'reject'>('accept');
  const [entry, setEntry] = useState({ name: '', cityName: '', cityCode: '', standard: '', reason: '' });
  const [forms, setForms] = useState<readonly string[]>([]);
  const [error, setError] = useState<MessageKey | null>(null);
  const open = async () => {
    const found = (await loadStoreProposals().catch(() => [])).find((x) => x.id === props.proposalId);
    setError(found ? null : 'storeProposal.failed');
    if (!found) return;
    setEntry((e) => ({ ...e, name: found.name, cityName: found.cityName }));
    setForms(found.forms.map((f) => f.templateId));
    setP(found);
  };
  const text = (key: 'name' | 'cityName' | 'cityCode' | 'reason', hint?: MessageKey) => (
    <TextField
      id={`store-${key}-${props.proposalId}`}
      label={t(`storeProposal.${key}`)}
      {...(hint ? { hint: t(hint) } : {})}
      value={entry[key]}
      onChange={(e) => {
        const { value } = e.currentTarget;
        setEntry((x) => ({ ...x, [key]: value }));
      }}
    />
  );
  const send = async () => {
    const { reason, ...store } = entry;
    const input =
      mode === 'accept' ? { decision: mode, ...store, templateIds: forms } : { decision: mode, reason };
    const r = await decideStoreProposal(props.proposalId, input).catch(() => 'failed' as const);
    if (r === 'ok') props.onDone();
    else setError(`storeProposal.${r}`);
  };
  const message = error ? <FormMessage tone="error">{t(error)}</FormMessage> : null;
  if (!p)
    return (
      <>
        <Button
          size="sm"
          aria-label={`${t('storeProposal.open')}: ${props.label}`}
          onClick={() => void open()}
        >
          {t('storeProposal.open')}
        </Button>
        {message}
      </>
    );
  const facts = [
    p.address,
    p.openingOn && t('storeProposal.opening', { date: dayLabel(p.openingOn, language) }),
    p.note,
  ];
  const ready =
    mode === 'reject'
      ? entry.reason.trim() !== ''
      : [entry.name, entry.cityName, entry.cityCode, entry.standard].every((x) => x.trim() !== '');
  return (
    <Form onSubmit={send}>
      <p>
        {[countryName(p.countryCode, language), ...facts].filter(Boolean).join(' · ')}
        <br />
        {t('storeProposal.by', { name: p.proposedBy })}
      </p>
      {mode === 'accept' ? (
        <>
          {text('name')}
          {text('cityName')}
          {text('cityCode', 'storeProposal.cityCodeHint')}
          <SelectField
            id={`store-standard-${p.id}`}
            label={t('storeProposal.standard')}
            value={entry.standard}
            options={[
              { value: '', label: t('mi.choose') },
              { value: 'S', label: 'S' },
              { value: 'L', label: 'L' },
            ]}
            onChange={(e) => {
              const { value } = e.currentTarget;
              setEntry((x) => ({ ...x, standard: value }));
            }}
          />
          {p.forms.length > 0 ? (
            <CheckboxGroup
              legend={t('storeProposal.forms')}
              options={p.forms.map((f) => ({ id: f.templateId, label: f.name }))}
              value={forms}
              onChange={setForms}
            />
          ) : (
            <p>{t('storeProposal.noForms')}</p>
          )}
        </>
      ) : (
        text('reason', 'storeProposal.reasonHint')
      )}
      {message}
      <div>
        <Button type="submit" disabled={!ready}>
          {t(mode === 'accept' ? 'storeProposal.create' : 'storeProposal.refuseNow')}
        </Button>{' '}
        <Button
          variant="quiet"
          onClick={() => {
            setMode(mode === 'accept' ? 'reject' : 'accept');
            setError(null);
          }}
        >
          {t(mode === 'accept' ? 'storeProposal.refuse' : 'storeProposal.back')}
        </Button>
      </div>
    </Form>
  );
}
