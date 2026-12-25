// /quotation-settings — E15 AC1 (D-40, D-51): a client's quotation settings per country. Directors and the sponsor set
// them, finance may correct them; saving again archives the active row. Model prices per currency below. Strings are i18n keys.
import { useEffect, useState, type InputHTMLAttributes } from 'react';
import {
  Button,
  Card,
  Form,
  FormMessage,
  SidePanel,
  DataTable,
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
import { countryName } from '../dates.ts';
import { FormButton } from '../form-button.tsx';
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
  const { t, language } = useI18n();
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
  const [editing, setEditing] = useState(false);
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
  const run = async (write: () => Promise<Outcome>, done: () => void) => {
    setOutcome(null);
    try {
      const r = await write();
      setOutcome(r);
      if (r !== 'ok') return;
      setReload((n) => n + 1);
      done();
    } catch {
      setOutcome('failed');
    }
  };
  const saveSettings = () =>
    run(
      () =>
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
      () => {
        setEditing(false);
      },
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
    setOutcome(null);
    setEditing(true);
  };
  const savePrice = (close: () => void) =>
    run(
      () =>
        saveModelPrice(clientId, {
          model: price.model.trim(),
          unitPrice: price.unitPrice.trim(),
          currency: price.currency.trim().toUpperCase(),
        }),
      () => {
        setPrice({ model: '', unitPrice: '', currency: '' });
        close();
      },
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

  const said = outcome ? (
    <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
      {t(`quoteSettings.outcome.${outcome}`)}
    </FormMessage>
  ) : null;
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
        {outcome === 'ok' ? said : null}
      </Card>
      {settings ? (
        <>
          <Card title={t('quoteSettings.configs')} titleId="qs-configs">
            {settings.configs.length === 0 ? <p>{t('quoteSettings.none')}</p> : null}
            {settings.configs.length > 0 ? (
              <DataTable
                caption={t('quoteSettings.configs')}
                rows={settings.configs}
                rowId={(c) => c.countryCode}
                columns={[
                  {
                    key: 'country',
                    label: t('quoteSettings.country'),
                    render: (c) => countryName(c.countryCode, language),
                    phone: 'title',
                  },
                  { key: 'currency', label: t('quoteSettings.currency'), render: (c) => c.currency },
                  { key: 'rate', label: t('quoteSettings.rate'), render: (c) => c.hourlyRate },
                  {
                    key: 'tax',
                    label: t('quoteSettings.taxMode'),
                    render: (c) => t(`quoteSettings.tax.${c.taxMode}`, { vat: c.vatRate ?? '' }),
                  },
                  { key: 'prefix', label: t('quoteSettings.prefix'), render: (c) => c.numberPrefix },
                  {
                    key: 'standard',
                    label: t('quoteSettings.standard'),
                    render: (c) =>
                      t('quoteSettings.standardLine', {
                        partial: String(Number(c.hoursPerSensorPartial)),
                        full: String(Number(c.hoursPerSensorFull)),
                        store: String(Number(c.hoursPerStore)),
                      }),
                  },
                  {
                    key: 'saved',
                    label: t('quoteSettings.col.saved'),
                    render: (c) => <Day on={c.savedOn} />,
                  },
                  {
                    key: 'do',
                    label: t('quoteSettings.edit'),
                    render: (c) => (
                      <Button
                        size="sm"
                        aria-label={`${t('quoteSettings.edit')}: ${countryName(c.countryCode, language)}`}
                        onClick={() => {
                          edit(c);
                        }}
                      >
                        {t('quoteSettings.edit')}
                      </Button>
                    ),
                  },
                ]}
              />
            ) : null}
            <div>
              <Button
                size="sm"
                aria-expanded={editing}
                onClick={() => {
                  setForm(EMPTY);
                  setParties({ seller: {}, buyer: {}, bank: {} });
                  setOutcome(null);
                  setEditing(!editing);
                }}
              >
                {t('quoteSettings.form')}
              </Button>
            </div>
            {editing ? (
              <SidePanel
                title={t('quoteSettings.form')}
                onClose={() => {
                  setEditing(false);
                }}
              >
                {' '}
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
                  {said}
                </Form>
              </SidePanel>
            ) : null}
          </Card>
          <Card title={t('quoteSettings.prices')} titleId="qs-prices">
            {settings.prices.length === 0 ? <p>{t('quoteSettings.noPrices')}</p> : null}
            {settings.prices.length > 0 ? (
              <DataTable
                caption={t('quoteSettings.prices')}
                rows={settings.prices}
                rowId={(p) => `${p.model}-${p.currency}`}
                columns={[
                  {
                    key: 'model',
                    label: t('quoteSettings.model'),
                    render: (p) => p.model,
                    sortValue: (p) => p.model,
                    phone: 'title',
                  },
                  { key: 'price', label: t('quoteSettings.price'), render: (p) => p.unitPrice },
                  { key: 'currency', label: t('quoteSettings.currency'), render: (p) => p.currency },
                  {
                    key: 'saved',
                    label: t('quoteSettings.col.saved'),
                    render: (p) => <Day on={p.savedOn} />,
                  },
                ]}
              />
            ) : null}
            <FormButton label={t('quoteSettings.addPrice')}>
              {(close) => (
                <Form onSubmit={() => savePrice(close)}>
                  {priceField('model', 'model', 'model')}
                  {priceField('unitPrice', 'price', 'price')}
                  {priceField('currency', 'price-currency', 'priceCurrency')}
                  <Button type="submit">{t('quoteSettings.savePrice')}</Button>
                  {outcome === 'ok' ? null : said}
                </Form>
              )}
            </FormButton>
          </Card>
        </>
      ) : null}
    </>
  );
}
