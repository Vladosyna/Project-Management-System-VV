// D-62 / D-63 (Vlad, 8 Dec): on a store's Commercial tab — (1) its own pricing: the calculated amount (client price
// list × plan and the time standard, or the store's own rate and hours, planned or as installed) with a form to set
// them, a reason required; (2) for each client PO entered here, per covered store: calculated, quoted (sent
// quotations) and the PO amount, with the check "sum of calculated ≤ PO". Staff only; i18n keys only.
import { useEffect, useState } from 'react';
import { Button, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import {
  loadStoreAmounts,
  saveSitePricing,
  type CommercialRecord,
  type LinkedStore,
  type StoreAmount,
} from '../api.ts';

const cents = (v: string) => Math.round(Number(v) * 100);
const money = (c: number) => (c / 100).toFixed(2);

/** Sum of the calculated amounts, when all are known and in the PO's currency; null otherwise. */
export function calculatedSum(rows: readonly StoreAmount[], currency: string): string | null {
  if (rows.some((r) => r.calculated?.currency !== currency)) return null;
  return money(rows.reduce((a, r) => a + cents(r.calculated?.amount ?? '0'), 0));
}

export function StorePricing(props: { siteId: string }) {
  const { t } = useI18n();
  const [row, setRow] = useState<StoreAmount | null | 'forbidden'>(null);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ basis: 'actual', rate: '', hours: '', reason: '' });
  const [outcome, setOutcome] = useState<'ok' | 'forbidden' | 'invalid' | 'failed' | null>(null);
  useEffect(() => {
    loadStoreAmounts([props.siteId], 'all').then(
      (r) => {
        setRow(r ? (r[0] ?? null) : 'forbidden');
      },
      () => {
        setRow(null);
      },
    );
  }, [props.siteId, version]);
  if (row === 'forbidden' || row === null) return null;
  const c = row.calculated;
  const save = async () => {
    setOutcome(null);
    const r = await saveSitePricing(props.siteId, {
      basis: form.basis,
      ...(form.rate.trim() ? { hourlyRate: form.rate.trim() } : {}),
      ...(form.hours.trim() ? { hours: Number(form.hours) } : {}),
      reason: form.reason.trim(),
    }).catch(() => 'failed' as const);
    setOutcome(r);
    if (r === 'ok') {
      setEditing(false);
      setVersion((n) => n + 1);
    }
  };
  const text = (key: 'rate' | 'hours' | 'reason') => (
    <TextField
      id={`sp-${key}`}
      label={t(`pricing.${key}`)}
      value={form[key]}
      onChange={(e) => {
        setForm({ ...form, [key]: e.currentTarget.value });
      }}
    />
  );
  return (
    <section aria-labelledby="sp-title">
      <h3 id="sp-title">{t('pricing.title')}</h3>
      {c ? (
        <p>
          {t('pricing.calculated', { amount: `${c.amount} ${c.currency}`, sensors: String(c.sensors) })} ·{' '}
          {t(`pricing.basis.${c.basis}`)}
          {c.pricingReason ? ` — ${c.pricingReason}` : ''}
          {c.missingPrices.length > 0
            ? ` · ${t('pricing.noPrice', { models: c.missingPrices.join(', ') })}`
            : ''}
        </p>
      ) : (
        <p>{t(`pricing.missing.${row.missing ?? 'plan'}`)}</p>
      )}
      {row.quotations.length > 0 ? (
        <p>
          {t('pricing.quoted')}:{' '}
          {row.quotations.map((q) => `${q.number} · ${q.total} ${q.currency}`).join('; ')}
        </p>
      ) : null}
      {editing ? (
        <Form onSubmit={save}>
          <SelectField
            id="sp-basis"
            label={t('pricing.basis')}
            value={form.basis}
            options={[
              { value: 'planned', label: t('pricing.basis.planned') },
              { value: 'actual', label: t('pricing.basis.actual') },
            ]}
            onChange={(e) => {
              setForm({ ...form, basis: e.currentTarget.value });
            }}
          />
          {text('rate')}
          {text('hours')}
          {text('reason')}
          <Button type="submit">{t('pricing.save')}</Button>{' '}
          <Button
            variant="secondary"
            onClick={() => {
              setEditing(false);
            }}
          >
            {t('commercial.cancel')}
          </Button>
        </Form>
      ) : (
        <Button
          variant="secondary"
          onClick={() => {
            setEditing(true);
          }}
        >
          {t('pricing.edit')}
        </Button>
      )}
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`pricing.outcome.${outcome}`)}</FormMessage>
      ) : null}
    </section>
  );
}

/** One client PO entered on this store: per covered store, calculated / quoted, and the sum against the PO. */
export function PoCheck(props: { siteId: string; projectId: string; record: CommercialRecord }) {
  const { t } = useI18n();
  const r = props.record;
  const [rows, setRows] = useState<StoreAmount[] | null>(null);
  const stores: LinkedStore[] = [
    { siteId: props.siteId, projectId: props.projectId, name: '' },
    ...r.linkedSites,
  ];
  const ids = stores.map((s) => s.siteId).join(',');
  useEffect(() => {
    loadStoreAmounts(ids.split(','), r.part).then(
      (x) => {
        setRows(x ?? null);
      },
      () => {
        setRows(null);
      },
    );
  }, [ids, r.part]);
  if (!rows || !r.money) return null;
  const sum = calculatedSum(rows, r.money.currency);
  const over = sum !== null && cents(sum) > cents(r.money.amount);
  return (
    <section aria-label={t('poCheck.title', { po: r.reference ?? '' })}>
      <h4>{t('poCheck.title', { po: r.reference ?? '' })}</h4>
      <table className="ocs-table">
        <thead>
          <tr>
            <th scope="col">{t('poCheck.store')}</th>
            <th scope="col">{t('poCheck.calculated')}</th>
            <th scope="col">{t('poCheck.quoted')}</th>
          </tr>
        </thead>
        <tbody>
          {stores.map((s) => {
            const a = rows.find((x) => x.siteId === s.siteId);
            return (
              <tr key={s.siteId}>
                <td>{s.projectId}</td>
                <td>
                  {a?.calculated
                    ? `${a.calculated.amount} ${a.calculated.currency}`
                    : t(`pricing.missing.${a?.missing ?? 'plan'}`)}
                </td>
                <td>
                  {a && a.quotations.length > 0
                    ? a.quotations.map((q) => `${q.number} · ${q.total} ${q.currency}`).join('; ')
                    : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p>
        {t('poCheck.sum', {
          sum: sum === null ? '—' : `${sum} ${r.money.currency}`,
          po: `${r.money.amount} ${r.money.currency}`,
        })}
      </p>
      {over ? <FormMessage tone="error">{t('poCheck.over')}</FormMessage> : null}
      {sum === null ? <p>{t('poCheck.incomplete')}</p> : null}
    </section>
  );
}
