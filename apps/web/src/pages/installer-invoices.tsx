// Installers tab — invoices of a job (E12 AC7; P-05, P-07; D-56 (1)). Each invoice with its status; Confirm for one an
// AI agent proposed; Check against the installer's CEO-approved quote (at most +10 % in EUR) and the visit (done) — a
// refusal shows the reasons, and a person may Dispute with a note; for a checked invoice, the DingTalk OA payment
// request reference. A new invoice: installer, number, date, amount, currency (rate unless EUR). Staff only.
import { useState } from 'react';
import { Button, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import { checkInstallerInvoice, installerWrite, type InstallerInvoice } from '../api.ts';
import { FormButton } from '../form-button.tsx';
import { dayLabel } from '../dates.ts';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'rule' | 'conflict' | 'failed';

function InvoiceRow(props: { invoice: InstallerInvoice; onDone: () => void }) {
  const { t, language } = useI18n();
  const v = props.invoice;
  const [note, setNote] = useState('');
  const [payRef, setPayRef] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const id = encodeURIComponent(v.id);
  const done = (r: Outcome) => {
    setOutcome(r);
    if (r === 'ok') props.onDone();
  };
  const write = (path: string, body: Record<string, unknown>) =>
    installerWrite(path, body).then(done, () => {
      done('failed');
    });
  const check = (outcome: 'checked' | 'disputed') =>
    checkInstallerInvoice(v.id, outcome === 'disputed' ? { outcome, note: note.trim() } : { outcome }).then(
      (r) => {
        setReason(r.reason ?? null);
        done(r.outcome);
      },
      () => {
        done('failed');
      },
    );
  return (
    <li className="ocs-board__card">
      <div className="ocs-board__title">
        {t('invoices.line', {
          ref: v.reference,
          date: dayLabel(v.invoiceDate, language),
          installer: v.installer,
          amount: `${v.amount} ${v.currency}`,
          eur: v.eur,
        })}
      </div>
      <div className="ocs-board__meta">
        {t(`invoices.status.${v.status}`)}
        {v.note ? ` · ${v.note}` : ''}
        {v.paymentRef ? ` · ${t('invoices.paymentRef')}: ${v.paymentRef}` : ''}
        {v.confirmed ? '' : ` · ${t('invoices.proposed')}`}
      </div>
      {!v.confirmed ? (
        <Button variant="secondary" onClick={() => void write(`installer-invoices/${id}/confirm`, {})}>
          {t('commercial.confirm')}
        </Button>
      ) : null}
      {v.confirmed && v.status === 'received' ? (
        <div className="ocs-stack">
          <div>
            <Button onClick={() => void check('checked')}>{t('invoices.check')}</Button>
          </div>
          <TextField
            id={`invoice-note-${v.id}`}
            label={t('invoices.disputeNote')}
            value={note}
            onChange={(e) => {
              setNote(e.currentTarget.value);
            }}
          />
          <div>
            <Button variant="secondary" disabled={note.trim() === ''} onClick={() => void check('disputed')}>
              {t('invoices.dispute')}
            </Button>
          </div>
        </div>
      ) : null}
      {v.status === 'checked' ? (
        <Form
          onSubmit={() => write(`installer-invoices/${id}/payment-request`, { paymentRef: payRef.trim() })}
        >
          <TextField
            id={`invoice-pay-${v.id}`}
            label={t('invoices.paymentRef')}
            value={payRef}
            onChange={(e) => {
              setPayRef(e.currentTarget.value);
            }}
          />
          <div>
            <Button type="submit" disabled={payRef.trim() === ''}>
              {t('invoices.requestPayment')}
            </Button>
          </div>
        </Form>
      ) : null}
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
          {reason ? t('invoices.refused', { reason }) : t(`installers.outcome.${outcome}`)}
        </FormMessage>
      ) : null}
    </li>
  );
}

export function JobInvoices(props: {
  jobId: string;
  invoices: readonly InstallerInvoice[];
  partners: readonly { id: string; name: string }[];
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [partnerId, setPartnerId] = useState(props.partners[0]?.id ?? '');
  const [reference, setReference] = useState('');
  const [date, setDate] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('EUR');
  const [rate, setRate] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const key = props.jobId.slice(0, 8);
  const cur = currency.trim().toUpperCase();
  const field = (id: string, label: string, value: string, set: (v: string) => void, type = 'text') => (
    <TextField
      id={`invoice-${key}-${id}`}
      label={label}
      type={type}
      value={value}
      onChange={(e) => {
        set(e.currentTarget.value);
      }}
    />
  );
  return (
    <div className="ocs-stack">
      <h4>{t('invoices.title')}</h4>
      {props.invoices.length === 0 ? <p>{t('invoices.none')}</p> : null}
      <ul className="ocs-board__list">
        {props.invoices.map((v) => (
          <InvoiceRow key={v.id} invoice={v} onDone={props.onDone} />
        ))}
      </ul>
      <FormButton label={t('invoices.new')}>
        {(close) => (
          <Form
            onSubmit={async () => {
              const r = await installerWrite(`installer-jobs/${encodeURIComponent(props.jobId)}/invoices`, {
                partnerId: partnerId || props.partners[0]?.id,
                reference: reference.trim(),
                invoiceDate: date,
                amount: amount.trim(),
                currency: cur,
                fxDate: date,
                ...(cur === 'EUR' ? {} : { fxRate: rate.trim() }),
              }).catch(() => 'failed' as const);
              setOutcome(r);
              if (r !== 'ok') return;
              setReference('');
              setAmount('');
              close();
              props.onDone();
            }}
          >
            <SelectField
              id={`invoice-${key}-partner`}
              label={t('installers.col.installer')}
              value={partnerId}
              options={props.partners.map((p) => ({ value: p.id, label: p.name }))}
              onChange={(e) => {
                setPartnerId(e.currentTarget.value);
              }}
            />
            {field('ref', t('invoices.reference'), reference, setReference)}
            {field('date', t('invoices.date'), date, setDate, 'date')}
            {field('amount', t('invoices.amount'), amount, setAmount)}
            {field('currency', t('invoices.currency'), currency, setCurrency)}
            {cur === 'EUR' ? null : field('rate', t('invoices.rate'), rate, setRate)}
            <div>
              <Button type="submit">{t('invoices.record')}</Button>
            </div>
            {outcome ? (
              <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
                {t(`installers.outcome.${outcome}`)}
              </FormMessage>
            ) : null}
          </Form>
        )}
      </FormButton>
    </div>
  );
}
