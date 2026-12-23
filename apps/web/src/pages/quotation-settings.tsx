// /quotation-settings — E15 AC1 (D-40, D-51): a client's quotation settings per country. Directors and the sponsor set
// them, finance may correct them; saving again archives the active row. Model prices per currency below. Strings are i18n keys.
import { useEffect, useState, type InputHTMLAttributes } from 'react';
import {
  Button,
  Card,
  Form,
  FormMessage,
  PageHeader,
  SelectField,
  TextArea,
  TextField,
  useI18n,
} from '@ocs/ui';
import {
  loadPortfolio,
  loadQuotationSettings,
  saveModelPrice,
  saveQuotationConfig,
  type ClientSummary,
  type ModelPrice,
  type QuotationConfig,
} from '../api.ts';
import { Day } from '../day.tsx';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';
interface Settings {
  configs: QuotationConfig[];
  prices: ModelPrice[];
}
const PARTY = {
  seller: ['name', 'address', 'taxId'],
  buyer: ['name', 'address', 'taxId'],
  bank: ['beneficiary', 'name', 'iban', 'swift'],
} as const;
const EMPTY = {
  country: '',
  currency: '',
  rate: '',
  taxMode: 'reverse_charge',
  vat: '',
  terms: '',
  prefix: '',
  // D-63: the time standard; D-40 / D-42 by default.
  partial: '1',
  full: '2',
  perStore: '2',
  counted: 'G6, G6S, G6H, G6 WiFi, G6S WiFi, B1',
};

function PartyFields(props: {
  side: keyof typeof PARTY;
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
}) {
  const { t } = useI18n();
  return (
    <>
      {PARTY[props.side].map((key) => (
        <TextField
          key={key}
          id={`qs-${props.side}-${key}`}
          label={t(
            `quoteSettings.${props.side}${key[0]?.toUpperCase() ?? ''}${key.slice(1)}` as 'quoteSettings.sellerName',
          )}
          value={props.values[key] ?? ''}
          onChange={(e) => {
            props.onChange(key, e.currentTarget.value);
          }}
        />
      ))}
    </>
  );
}

/** Also a tab of Admin (interface revision, 21 Dec): there without its own page header. */
export function QuotationSettingsPage(props: { embedded?: boolean } = {}) {
  const { t } = useI18n();
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [clientId, setClientId] = useState('');
  const [data, setData] = useState<Settings | 'forbidden' | 'failed' | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [parties, setParties] = useState<Record<keyof typeof PARTY, Record<string, string>>>({
    seller: {},
    buyer: {},
    bank: {},
  });
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [reload, setReload] = useState(0);
  const [price, setPrice] = useState({ model: '', unitPrice: '', currency: '' });
  useEffect(() => {
    loadPortfolio().then(
      (p) => {
        setClients(p.clients);
      },
      () => {
        setData('failed');
      },
    );
  }, []);
  useEffect(() => {
    if (!clientId) return;
    loadQuotationSettings(clientId).then(
      (s) => {
        setData(s ?? 'forbidden');
      },
      () => {
        setData('failed');
      },
    );
  }, [clientId, reload]);

  const settings = typeof data === 'object' && data !== null ? data : null;
  const field = (key: keyof typeof EMPTY) => (e: { currentTarget: { value: string } }) => {
    setForm({ ...form, [key]: e.currentTarget.value });
  };
  const input = (
    key: 'country' | 'currency' | 'rate' | 'vat' | 'prefix' | 'partial' | 'full' | 'perStore' | 'counted',
    more: Pick<InputHTMLAttributes<HTMLInputElement>, 'maxLength' | 'inputMode'> = {},
  ) => (
    <TextField
      id={`qs-${key}`}
      label={t(`quoteSettings.${key}`)}
      value={form[key]}
      onChange={field(key)}
      {...more}
    />
  );
  const run = async (write: () => Promise<Outcome>) => {
    setOutcome(null);
    try {
      const r = await write();
      setOutcome(r);
      if (r === 'ok') setReload((n) => n + 1);
    } catch {
      setOutcome('failed');
    }
  };
  const saveSettings = () =>
    run(() =>
      saveQuotationConfig(clientId, {
        countryCode: form.country.trim().toUpperCase(),
        currency: form.currency.trim().toUpperCase(),
        hourlyRate: form.rate.trim(),
        taxMode: form.taxMode,
        ...(form.taxMode === 'ddp_local_vat' ? { vatRate: form.vat.trim() } : {}),
        seller: parties.seller,
        buyer: parties.buyer,
        bank: parties.bank,
        terms: form.terms
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        numberPrefix: form.prefix.trim().toUpperCase(),
        hoursPerSensorPartial: Number(form.partial),
        hoursPerSensorFull: Number(form.full),
        hoursPerStore: Number(form.perStore),
        countedModels: form.counted
          .split(',')
          .map((m) => m.trim())
          .filter(Boolean),
      }),
    );
  /** D-63: edit a country's settings — the form starts from the saved ones, so nothing is retyped. */
  const edit = (c: QuotationConfig) => {
    setForm({
      country: c.countryCode,
      currency: c.currency,
      rate: c.hourlyRate,
      taxMode: c.taxMode,
      vat: c.vatRate ?? '',
      terms: c.terms.join('\n'),
      prefix: c.numberPrefix,
      partial: String(Number(c.hoursPerSensorPartial)),
      full: String(Number(c.hoursPerSensorFull)),
      perStore: String(Number(c.hoursPerStore)),
      counted: c.countedModels.join(', '),
    });
    setParties({ seller: c.seller, buyer: c.buyer, bank: c.bank });
  };
  const savePrice = () =>
    run(() =>
      saveModelPrice(clientId, {
        model: price.model.trim(),
        unitPrice: price.unitPrice.trim(),
        currency: price.currency.trim().toUpperCase(),
      }),
    );
  const priceField = (key: keyof typeof price, id: string, label: 'model' | 'price' | 'priceCurrency') => (
    <TextField
      id={`qs-${id}`}
      label={t(`quoteSettings.${label}`)}
      value={price[key]}
      onChange={(e) => {
        setPrice({ ...price, [key]: e.currentTarget.value });
      }}
    />
  );

  return (
    <>
      {props.embedded ? null : (
        <PageHeader eyebrow={`/ ${t('quotationSettings.title')}`} title={t('quotationSettings.title')} />
      )}
      <Card>
        <p>{t('quoteSettings.intro')}</p>
        <SelectField
          id="qs-client"
          label={t('quoteSettings.client')}
          value={clientId}
          options={[
            { value: '', label: t('quoteSettings.pickClient') },
            ...clients.map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` })),
          ]}
          onChange={(e) => {
            setClientId(e.currentTarget.value);
          }}
        />
        {data === 'forbidden' ? <p>{t('quoteSettings.noAccess')}</p> : null}
        {data === 'failed' ? <FormMessage tone="error">{t('quoteSettings.failed')}</FormMessage> : null}
        {outcome ? (
          <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
            {t(`quoteSettings.outcome.${outcome}`)}
          </FormMessage>
        ) : null}
      </Card>
      {settings ? (
        <>
          <Card title={t('quoteSettings.configs')} titleId="qs-configs">
            {settings.configs.length === 0 ? <p>{t('quoteSettings.none')}</p> : null}
            {settings.configs.length > 0 ? (
              <table className="ocs-table">
                <thead>
                  <tr>
                    <th scope="col">{t('quoteSettings.country')}</th>
                    <th scope="col">{t('quoteSettings.currency')}</th>
                    <th scope="col">{t('quoteSettings.rate')}</th>
                    <th scope="col">{t('quoteSettings.taxMode')}</th>
                    <th scope="col">{t('quoteSettings.prefix')}</th>
                    <th scope="col">{t('quoteSettings.standard')}</th>
                    <th scope="col">{t('quoteSettings.col.saved')}</th>
                    <th scope="col">
                      <span className="ocs-visually-hidden">{t('quoteSettings.edit')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {settings.configs.map((c) => (
                    <tr key={c.countryCode}>
                      <td>{c.countryCode}</td>
                      <td>{c.currency}</td>
                      <td>{c.hourlyRate}</td>
                      <td>{t(`quoteSettings.tax.${c.taxMode}`, { vat: c.vatRate ?? '' })}</td>
                      <td>{c.numberPrefix}</td>
                      <td>
                        {t('quoteSettings.standardLine', {
                          partial: String(Number(c.hoursPerSensorPartial)),
                          full: String(Number(c.hoursPerSensorFull)),
                          store: String(Number(c.hoursPerStore)),
                        })}
                      </td>
                      <td>
                        <Day on={c.savedOn} />
                      </td>
                      <td>
                        <Button
                          variant="secondary"
                          aria-label={`${t('quoteSettings.edit')}: ${c.countryCode}`}
                          onClick={() => {
                            edit(c);
                          }}
                        >
                          {t('quoteSettings.edit')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            <h3>{t('quoteSettings.form')}</h3>
            <Form onSubmit={saveSettings}>
              {input('country', { maxLength: 2 })}
              {input('currency', { maxLength: 3 })}
              {input('rate', { inputMode: 'decimal' })}
              <SelectField
                id="qs-tax"
                label={t('quoteSettings.taxMode')}
                value={form.taxMode}
                options={[
                  { value: 'reverse_charge', label: t('quoteSettings.tax.reverse_charge') },
                  { value: 'ddp_local_vat', label: t('quoteSettings.tax.ddp_local_vat', { vat: '' }) },
                ]}
                onChange={field('taxMode')}
              />
              {form.taxMode === 'ddp_local_vat' ? input('vat', { inputMode: 'decimal' }) : null}
              {(['seller', 'buyer', 'bank'] as const).map((side) => (
                <PartyFields
                  key={side}
                  side={side}
                  values={parties[side]}
                  onChange={(key, value) => {
                    setParties({ ...parties, [side]: { ...parties[side], [key]: value } });
                  }}
                />
              ))}
              <TextArea
                id="qs-terms"
                label={t('quoteSettings.terms')}
                value={form.terms}
                onChange={field('terms')}
              />
              {input('prefix', { maxLength: 20 })}
              <h4>{t('quoteSettings.standard')}</h4>
              {input('partial', { inputMode: 'decimal' })}
              {input('full', { inputMode: 'decimal' })}
              {input('perStore', { inputMode: 'decimal' })}
              {input('counted')}
              <Button type="submit">{t('quoteSettings.save')}</Button>
            </Form>
          </Card>
          <Card title={t('quoteSettings.prices')} titleId="qs-prices">
            {settings.prices.length === 0 ? <p>{t('quoteSettings.noPrices')}</p> : null}
            {settings.prices.length > 0 ? (
              <table className="ocs-table">
                <thead>
                  <tr>
                    <th scope="col">{t('quoteSettings.model')}</th>
                    <th scope="col">{t('quoteSettings.price')}</th>
                    <th scope="col">{t('quoteSettings.currency')}</th>
                    <th scope="col">{t('quoteSettings.col.saved')}</th>
                  </tr>
                </thead>
                <tbody>
                  {settings.prices.map((p) => (
                    <tr key={`${p.model}-${p.currency}`}>
                      <td>{p.model}</td>
                      <td>{p.unitPrice}</td>
                      <td>{p.currency}</td>
                      <td>
                        <Day on={p.savedOn} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            <Form onSubmit={savePrice}>
              {priceField('model', 'model', 'model')}
              {priceField('unitPrice', 'price', 'price')}
              {priceField('currency', 'price-currency', 'priceCurrency')}
              <Button type="submit">{t('quoteSettings.savePrice')}</Button>
            </Form>
          </Card>
        </>
      ) : null}
    </>
  );
}
