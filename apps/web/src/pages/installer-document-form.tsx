// Installation costs — record an installer's quote or invoice for one market (D-66 (1), (2)): installer, reference,
// date, currency (rate unless EUR), the stores it covers (an invoice with each store's visit outcome), and its lines,
// each for one store or common to all (split equally). A deduction is entered positive. An invoice may name the
// confirmed quote of the same installer it settles. A person's entry is confirmed at once. Every string is an i18n key.
import { useState } from 'react';
import { Button, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import { installerWrite, type MarketCosts, type SiteSummary } from '../api.ts';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'rule' | 'conflict' | 'failed';
type Visit = 'done' | 'skipped' | 'partial';
const LINE_KINDS = ['unit', 'hour', 'travel', 'wasted_visit', 'extra', 'deduction'] as const;
type LineKind = (typeof LINE_KINDS)[number];
interface Line {
  siteId: string;
  kind: LineKind;
  description: string;
  quantity: string;
  unitPrice: string;
}
const emptyLine = (): Line => ({ siteId: '', kind: 'unit', description: '', quantity: '1', unitPrice: '' });

export function InstallerDocumentForm(props: {
  clientId: string;
  countryCode: string;
  stores: readonly SiteSummary[];
  partners: readonly { id: string; name: string }[];
  documents: MarketCosts['documents'];
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [kind, setKind] = useState<'quote' | 'invoice'>('quote');
  const [partnerId, setPartnerId] = useState(props.partners[0]?.id ?? '');
  const [reference, setReference] = useState('');
  const [date, setDate] = useState('');
  const [currency, setCurrency] = useState('EUR');
  const [rate, setRate] = useState('');
  const [quoteId, setQuoteId] = useState('');
  const [visits, setVisits] = useState<Map<string, Visit>>(new Map());
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const chosen = props.stores.filter((s) => visits.has(s.id));
  const quotes = props.documents.filter(
    (d) => d.kind === 'quote' && d.confirmed && d.partnerId === partnerId,
  );
  const setLine = (n: number, patch: Partial<Line>) => {
    setLines(lines.map((l, i) => (i === n ? { ...l, ...patch } : l)));
  };
  const ready =
    partnerId !== '' &&
    reference.trim() !== '' &&
    date !== '' &&
    chosen.length > 0 &&
    (currency === 'EUR' || rate.trim() !== '') &&
    lines.every((l) => l.description.trim() !== '' && l.unitPrice.trim() !== '' && Number(l.quantity) > 0);

  const submit = async () => {
    const body = {
      clientId: props.clientId,
      countryCode: props.countryCode,
      partnerId,
      kind,
      reference: reference.trim(),
      documentDate: date,
      fxDate: date,
      currency,
      ...(currency === 'EUR' ? {} : { fxRate: rate.trim() }),
      ...(kind === 'invoice' && quoteId ? { quoteId } : {}),
      sites: chosen.map((s) => ({
        siteId: s.id,
        ...(kind === 'invoice' ? { outcome: visits.get(s.id) } : {}),
      })),
      lines: lines.map((l) => ({
        siteId: l.siteId === '' ? null : l.siteId,
        kind: l.kind,
        description: l.description.trim(),
        quantity: Number(l.quantity),
        unitPrice: l.unitPrice.trim(),
      })),
    };
    const r = await installerWrite('installer-documents', body).catch(() => 'failed' as const);
    setOutcome(r);
    if (r === 'ok') {
      setReference('');
      setQuoteId('');
      setVisits(new Map());
      setLines([emptyLine()]);
      props.onDone();
    }
  };

  const storeOptions = [
    { value: '', label: t('installationCosts.form.common') },
    ...chosen.map((s) => ({ value: s.id, label: s.projectId })),
  ];

  return (
    <Form onSubmit={submit}>
      <h2>{t('installationCosts.form.title')}</h2>
      <SelectField
        id="doc-kind"
        label={t('installationCosts.kind')}
        value={kind}
        onChange={(e) => {
          setKind(e.currentTarget.value as 'quote' | 'invoice');
        }}
        options={[
          { value: 'quote', label: t('installationCosts.kind.quote') },
          { value: 'invoice', label: t('installationCosts.kind.invoice') },
        ]}
      />
      <SelectField
        id="doc-partner"
        label={t('installationCosts.installer')}
        value={partnerId}
        onChange={(e) => {
          setPartnerId(e.currentTarget.value);
        }}
        options={props.partners.map((p) => ({ value: p.id, label: p.name }))}
      />
      <TextField
        id="doc-reference"
        label={t('installationCosts.form.reference')}
        value={reference}
        onChange={(e) => {
          setReference(e.currentTarget.value);
        }}
      />
      <TextField
        id="doc-date"
        type="date"
        label={t('installationCosts.form.date')}
        value={date}
        onChange={(e) => {
          setDate(e.currentTarget.value);
        }}
      />
      <TextField
        id="doc-currency"
        label={t('installationCosts.form.currency')}
        value={currency}
        maxLength={3}
        onChange={(e) => {
          setCurrency(e.currentTarget.value.toUpperCase());
        }}
      />
      {currency === 'EUR' ? null : (
        <TextField
          id="doc-rate"
          label={t('installationCosts.form.rate')}
          value={rate}
          onChange={(e) => {
            setRate(e.currentTarget.value);
          }}
        />
      )}
      {kind === 'invoice' ? (
        <SelectField
          id="doc-quote"
          label={t('installationCosts.form.quote')}
          value={quoteId}
          onChange={(e) => {
            setQuoteId(e.currentTarget.value);
          }}
          options={[
            { value: '', label: t('installationCosts.form.noQuote') },
            ...quotes.map((q) => ({ value: q.id, label: `${q.reference} · ${q.amount} ${q.currency}` })),
          ]}
        />
      ) : null}

      <fieldset>
        <legend>{t('installationCosts.form.stores')}</legend>
        {props.stores.map((s) => (
          <div key={s.id}>
            <label>
              <input
                type="checkbox"
                checked={visits.has(s.id)}
                onChange={(e) => {
                  const next = new Map(visits);
                  if (e.target.checked) next.set(s.id, 'done');
                  else next.delete(s.id);
                  setVisits(next);
                  if (!e.target.checked)
                    setLines(lines.map((l) => (l.siteId === s.id ? { ...l, siteId: '' } : l)));
                }}
              />{' '}
              {s.projectId} · {s.name}
            </label>
            {kind === 'invoice' && visits.has(s.id) ? (
              <SelectField
                id={`doc-visit-${s.id}`}
                label={`${t('installationCosts.outcome')} · ${s.projectId}`}
                value={visits.get(s.id)}
                onChange={(e) => {
                  setVisits(new Map(visits).set(s.id, e.currentTarget.value as Visit));
                }}
                options={(['done', 'skipped', 'partial'] as const).map((v) => ({
                  value: v,
                  label: t(`installationCosts.outcome.${v}`),
                }))}
              />
            ) : null}
          </div>
        ))}
      </fieldset>

      <fieldset>
        <legend>{t('installationCosts.form.lines')}</legend>
        {lines.map((l, n) => (
          <div key={n} className="ocs-stack">
            <SelectField
              id={`line-store-${String(n)}`}
              label={`${t('installationCosts.form.lineStore')} ${String(n + 1)}`}
              value={l.siteId}
              onChange={(e) => {
                setLine(n, { siteId: e.currentTarget.value });
              }}
              options={storeOptions}
            />
            <SelectField
              id={`line-kind-${String(n)}`}
              label={`${t('installationCosts.form.lineKind')} ${String(n + 1)}`}
              value={l.kind}
              onChange={(e) => {
                setLine(n, { kind: e.currentTarget.value as LineKind });
              }}
              options={LINE_KINDS.map((k) => ({ value: k, label: t(`installationCosts.line.${k}`) }))}
            />
            <TextField
              id={`line-description-${String(n)}`}
              label={`${t('installationCosts.form.lineDescription')} ${String(n + 1)}`}
              value={l.description}
              onChange={(e) => {
                setLine(n, { description: e.currentTarget.value });
              }}
            />
            <TextField
              id={`line-quantity-${String(n)}`}
              label={`${t('installationCosts.form.lineQuantity')} ${String(n + 1)}`}
              inputMode="decimal"
              value={l.quantity}
              onChange={(e) => {
                setLine(n, { quantity: e.currentTarget.value });
              }}
            />
            <TextField
              id={`line-price-${String(n)}`}
              label={`${t('installationCosts.form.linePrice')} ${String(n + 1)}`}
              inputMode="decimal"
              value={l.unitPrice}
              onChange={(e) => {
                setLine(n, { unitPrice: e.currentTarget.value });
              }}
            />
            {lines.length > 1 ? (
              <div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setLines(lines.filter((_, i) => i !== n));
                  }}
                >
                  {t('installationCosts.form.removeLine')}
                </Button>
              </div>
            ) : null}
          </div>
        ))}
        <div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setLines([...lines, emptyLine()]);
            }}
          >
            {t('installationCosts.form.addLine')}
          </Button>
        </div>
      </fieldset>
      <div>
        <Button type="submit" disabled={!ready}>
          {t('installationCosts.form.save')}
        </Button>
      </div>
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
          {t(`installers.outcome.${outcome}`)}
        </FormMessage>
      ) : null}
    </Form>
  );
}
