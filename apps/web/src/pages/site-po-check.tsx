// D-62 / D-63 (Vlad, 8 Dec): on a store's Commercial tab — (1) its own pricing: the calculated amount (client price
// list × plan and the time standard, or the store's own rate and hours, planned or as installed) with a form to set
// them, a reason required; (2) for each client PO entered here, per covered store: calculated, quoted (sent
// quotations) and the PO amount, with the check "sum of calculated ≤ PO". Staff only; i18n keys only.
import { useEffect, useState } from 'react';
import { Button, DataTable, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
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

/**
 * Sum of the sent quotations in the PO's currency (Vlad, 8 Dec: a quotation is always sent before the PO). A quotation
 * covering several stores is counted once. Null when there is none, one in another currency, or one that also covers
 * stores outside the PO (D-78).
 */
export function quotedSum(rows: readonly StoreAmount[], currency: string): string | null {
  const quotes = new Map(rows.flatMap((r) => r.quotations.map((q) => [q.number, q] as const)));
  if (quotes.size === 0 || [...quotes.values()].some((q) => q.currency !== currency || q.wider)) return null;
  return money([...quotes.values()].reduce((a, q) => a + cents(q.total), 0));
}

/** "G6-W×4, G6H x2" → [{model, count}]; null when a part is not "model × whole number". */
export function parseDevices(text: string): { model: string; count: number }[] | null {
  const parts = text
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  const out = parts.map((p) => /^(.+?)\s*[×xX*]\s*(\d{1,4})$/.exec(p));
  if (out.some((m) => !m)) return null;
  return out.map((m) => ({ model: (m?.[1] ?? '').trim(), count: Number(m?.[2]) }));
}

export function StorePricing(props: { siteId: string }) {
  const { t } = useI18n();
  const [row, setRow] = useState<StoreAmount | null | 'forbidden'>(null);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ basis: 'actual', rate: '', hours: '', devices: '', reason: '' });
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
    const devices = parseDevices(form.devices);
    if (!devices) {
      setOutcome('invalid');
      return;
    }
    const r = await saveSitePricing(props.siteId, {
      ...(devices.length > 0 ? { devices } : {}),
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
  const text = (key: 'rate' | 'hours' | 'devices' | 'reason') => (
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
          {text('devices')}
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
  const quoted = quotedSum(rows, r.money.currency);
  const po = cents(r.money.amount);
  const over = (sum !== null && cents(sum) > po) || (quoted !== null && cents(quoted) > po);
  return (
    <section aria-label={t('poCheck.title', { po: r.reference ?? '' })}>
      <h4>{t('poCheck.title', { po: r.reference ?? '' })}</h4>
      <DataTable
        caption={t('poCheck.title', { po: r.reference ?? '' })}
        rows={stores.map((s) => ({ ...s, amounts: rows.find((x) => x.siteId === s.siteId) }))}
        rowId={(s) => s.siteId}
        columns={[
          {
            key: 'store',
            label: t('poCheck.store'),
            phone: 'title',
            sortValue: (s) => s.projectId,
            render: (s) => s.projectId,
          },
          {
            key: 'calculated',
            label: t('poCheck.calculated'),
            wrap: true,
            render: ({ amounts: a }) =>
              a?.calculated
                ? `${a.calculated.amount} ${a.calculated.currency}`
                : t(`pricing.missing.${a?.missing ?? 'plan'}`),
          },
          {
            key: 'quoted',
            label: t('poCheck.quoted'),
            wrap: true,
            render: ({ amounts: a }) =>
              a && a.quotations.length > 0
                ? a.quotations.map((q) => `${q.number} · ${q.total} ${q.currency}`).join('; ')
                : '—',
          },
        ]}
      />
      <p>
        {t('poCheck.sum', {
          sum: sum === null ? '—' : `${sum} ${r.money.currency}`,
          quoted: quoted === null ? '—' : `${quoted} ${r.money.currency}`,
          po: `${r.money.amount} ${r.money.currency}`,
        })}
      </p>
      {over ? <FormMessage tone="error">{t('poCheck.over')}</FormMessage> : null}
      {sum === null ? <p>{t('poCheck.incomplete')}</p> : null}
    </section>
  );
}
