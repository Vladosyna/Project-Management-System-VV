// Installers tab — I2 (D-58): work billed outside the approved quote: an extra day, a cancelled visit. A PM records it with
// the reason; a director or the sponsor says who pays. The API decides who may do what. Staff only.
import { useEffect, useState } from 'react';
import { Button, Card, Form, FormMessage, SelectField, StatusChip, TextField, useI18n } from '@ocs/ui';
import { installerWrite, loadInstallerChanges, type InstallerChange, type InstallerChanges } from '../api.ts';

const KINDS = ['extra_day', 'extra_visit', 'cancellation', 'scope', 'other'] as const;
const PAYERS = ['vionvision', 'client', 'installer'] as const;
const TONE = { open: 'wait', approved: 'ok', refused: 'risk' } as const;
type Outcome = Awaited<ReturnType<typeof installerWrite>> | 'failed';

const EMPTY = {
  partnerId: '',
  description: '',
  amount: '',
  currency: 'EUR',
  fxRate: '',
  fxDate: '',
  reason: '',
  sourceRef: '',
};

function Decide(props: { change: InstallerChange; run: (path: string, body: object) => Promise<void> }) {
  const { t } = useI18n();
  const { change } = props;
  const [payer, setPayer] = useState('');
  const [note, setNote] = useState('');
  const id = encodeURIComponent(change.id);
  const decide = (decision: 'approved' | 'refused') =>
    props.run(`installer-changes/${id}/decision`, {
      decision,
      decisionRef: note.trim(),
      ...(decision === 'approved' ? { payer } : {}),
    });
  const written = note.trim().length >= 3;
  return (
    <Form onSubmit={() => decide('approved')}>
      <SelectField
        id={`change-payer-${change.id}`}
        label={t('installerChanges.payer')}
        value={payer}
        options={[
          { value: '', label: '—' },
          ...PAYERS.map((p) => ({ value: p, label: t(`installerChanges.payer.${p}`) })),
        ]}
        onChange={(e) => {
          setPayer(e.currentTarget.value);
        }}
      />
      <TextField
        id={`change-note-${change.id}`}
        label={t('installerChanges.note')}
        hint={t('installerChanges.noteHint')}
        value={note}
        onChange={(e) => {
          setNote(e.currentTarget.value);
        }}
      />
      <div>
        <Button type="submit" disabled={!written || payer === ''}>
          {t('installerChanges.approve')}
        </Button>{' '}
        <Button variant="secondary" disabled={!written} onClick={() => void decide('refused')}>
          {t('installerChanges.refuse')}
        </Button>{' '}
        <Button
          variant="quiet"
          disabled={!written}
          onClick={() => void props.run(`installer-changes/${id}/archive`, { reason: note.trim() })}
        >
          {t('installerChanges.takeBack')}
        </Button>
      </div>
    </Form>
  );
}

export function InstallerChangesCard(props: {
  siteId: string;
  partners: readonly { id: string; name: string }[];
}) {
  const { t } = useI18n();
  const [data, setData] = useState<InstallerChanges | 'failed' | null>(null);
  const [kind, setKind] = useState<(typeof KINDS)[number]>('extra_day');
  const [form, setForm] = useState(EMPTY);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [adding, setAdding] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    loadInstallerChanges(props.siteId).then(setData, () => {
      setData('failed');
    });
  }, [props.siteId, version]);
  if (data === null) return null;
  const run = async (path: string, body: object) => {
    const r = await installerWrite(path, { ...body }).catch(() => 'failed' as const);
    setOutcome(r);
    if (r === 'ok') setVersion((n) => n + 1);
  };
  const record = async () => {
    const filled = Object.fromEntries(Object.entries(form).filter(([, v]) => v.trim() !== ''));
    await run(`sites/${encodeURIComponent(props.siteId)}/installer-changes`, { ...filled, kind });
  };
  const field = (key: Exclude<keyof typeof EMPTY, 'partnerId'>, type = 'text') => (
    <TextField
      id={`change-${key}`}
      type={type}
      label={t(`installerChanges.${key}`)}
      value={form[key]}
      onChange={(e) => {
        setForm({ ...form, [key]: e.currentTarget.value });
      }}
    />
  );
  return (
    <Card title={t('installerChanges.title')} titleId="installer-changes">
      <p>{t('installerChanges.intro')}</p>
      {data === 'failed' ? <FormMessage tone="error">{t('installerChanges.failed')}</FormMessage> : null}
      {data !== 'failed' && data.changes.length > 0 ? (
        <>
          <ul className="ocs-board__list">
            {data.changes.map((c) => (
              <li key={c.id}>
                <strong>{t(`installerChanges.kind.${c.kind}`)}</strong> · {c.installer} · {c.amount}{' '}
                {c.currency}
                {c.currency === 'EUR' ? '' : ` (${c.eur} EUR)`} — {c.description}. {c.reason}
                {c.byAi ? ` · ${t('installerChanges.byAi')}` : ''}{' '}
                <StatusChip tone={TONE[c.status]}>
                  {c.payer
                    ? t('installerChanges.paidBy', { payer: t(`installerChanges.payer.${c.payer}`) })
                    : t(`installerChanges.status.${c.status}`)}
                </StatusChip>{' '}
                {c.decisionRef}
                {c.status === 'open' ? <Decide change={c} run={run} /> : null}
              </li>
            ))}
          </ul>
          <p>
            {t('installerChanges.sum', {
              vionvision: data.approvedEur.vionvision,
              client: data.approvedEur.client,
              installer: data.approvedEur.installer,
            })}
          </p>
        </>
      ) : null}
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
          {t(`installers.outcome.${outcome}`)}
        </FormMessage>
      ) : null}
      <details
        onToggle={(e) => {
          setAdding(e.currentTarget.open);
        }}
      >
        <summary>{t('installerChanges.record')}</summary>
        {adding ? (
          <Form onSubmit={record}>
            <SelectField
              id="change-partner"
              label={t('installers.col.installer')}
              value={form.partnerId}
              options={[
                { value: '', label: '—' },
                ...props.partners.map((p) => ({ value: p.id, label: p.name })),
              ]}
              onChange={(e) => {
                setForm({ ...form, partnerId: e.currentTarget.value });
              }}
            />
            <SelectField
              id="change-kind"
              label={t('installerChanges.kind')}
              value={kind}
              options={KINDS.map((k) => ({ value: k, label: t(`installerChanges.kind.${k}`) }))}
              onChange={(e) => {
                setKind(KINDS.find((k) => k === e.currentTarget.value) ?? 'other');
              }}
            />
            {field('description')}
            {field('reason')}
            {field('amount')}
            {field('currency')}
            {form.currency.trim() === 'EUR' ? null : field('fxRate')}
            {field('fxDate', 'date')}
            {field('sourceRef')}
            <Button type="submit" disabled={!form.partnerId || !form.amount || !form.fxDate}>
              {t('installerChanges.save')}
            </Button>
          </Form>
        ) : null}
      </details>
    </Card>
  );
}
