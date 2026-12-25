// /country-compliance — P4 (D-45 (3)(4)): a client's DPIA and LPA per country. Some clients agree them once per country
// (then one country record covers every store there), others per store (then they stay on each store's Commercial tab).
// A director sets which; staff record the country DPIA / LPA, and an AI agent's entry waits for a person to confirm.
// The agent's technical name is never shown, only "AI proposal" (review of #197). Every string is an i18n key.
import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  DataTable,
  Form,
  FormMessage,
  PageHeader,
  SelectField,
  TextField,
  useI18n,
} from '@ocs/ui';
import {
  confirmCountryRecord,
  loadCountryCompliance,
  loadPortfolio,
  proposeCountryRecord,
  setComplianceScope,
  type ClientSummary,
  type CountryCompliance,
} from '../api.ts';
import { FormButton } from '../form-button.tsx';
import { countryName, dayLabel } from '../dates.ts';
import { Day } from '../day.tsx';
import { COMMERCIAL_TABS, SectionTabs } from '../section-tabs.tsx';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';
const STATUSES = ['pending', 'approved', 'rejected'] as const;
const EMPTY = { country: '', kind: 'dpia', status: 'pending', reference: '', date: '' };

export function CountryCompliancePage() {
  const { t, language } = useI18n();
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [clientId, setClientId] = useState('');
  const [data, setData] = useState<CountryCompliance | 'forbidden' | 'failed' | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [reload, setReload] = useState(0);
  // A scope change is picked, then Change, then confirmed (Vlad on #217): it moves every store of the client.
  const [scope, setScope] = useState('');
  const [confirming, setConfirming] = useState(false);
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
    loadCountryCompliance(clientId).then(
      (c) => {
        setData(c ?? 'forbidden');
        setScope(c?.scope ?? '');
        setConfirming(false);
      },
      () => {
        setData('failed');
      },
    );
  }, [clientId, reload]);

  const run = async (write: () => Promise<Outcome>, done?: () => void) => {
    setOutcome(null);
    try {
      const r = await write();
      setOutcome(r);
      if (r !== 'ok') return;
      setReload((n) => n + 1);
      done?.();
    } catch {
      setOutcome('failed');
    }
  };
  const field = (key: keyof typeof EMPTY) => (e: { currentTarget: { value: string } }) => {
    setForm({ ...form, [key]: e.currentTarget.value });
  };
  const input = (key: 'country' | 'reference' | 'date', more: { maxLength?: number; type?: string } = {}) => (
    <TextField
      id={`cc-${key}`}
      label={t(`countryCompliance.${key}`)}
      value={form[key]}
      onChange={field(key)}
      {...more}
    />
  );
  const pick = (key: 'kind' | 'status', values: readonly string[]) => (
    <SelectField
      id={`cc-${key}`}
      label={t(`countryCompliance.${key}`)}
      value={form[key]}
      options={values.map((v) => ({ value: v, label: t(`countryCompliance.${key}.${v}` as never) }))}
      onChange={field(key)}
    />
  );
  const save = (close: () => void) =>
    run(
      () =>
        proposeCountryRecord(clientId, {
          countryCode: form.country.trim().toUpperCase(),
          kind: form.kind,
          status: form.status,
          recordDate: form.date,
          ...(form.reference.trim() ? { reference: form.reference.trim() } : {}),
        }),
      close,
    );
  const client = clients.find((c) => c.id === clientId)?.name ?? '';
  const info = typeof data === 'object' && data !== null ? data : null;

  return (
    <>
      <PageHeader eyebrow={`/ ${t('countryCompliance.title')}`} title={t('countryCompliance.title')} />
      <SectionTabs tabs={COMMERCIAL_TABS} section="commercial" />
      <Card>
        <p>{t('countryCompliance.intro')}</p>
        <SelectField
          id="cc-client"
          label={t('countryCompliance.client')}
          value={clientId}
          options={[
            { value: '', label: t('countryCompliance.pickClient') },
            ...clients.map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` })),
          ]}
          onChange={(e) => {
            setClientId(e.currentTarget.value);
          }}
        />
        {data === 'forbidden' ? <p>{t('countryCompliance.noAccess')}</p> : null}
        {data === 'failed' ? <FormMessage tone="error">{t('countryCompliance.failed')}</FormMessage> : null}
        {info ? (
          <SelectField
            id="cc-scope"
            label={t('countryCompliance.scope')}
            value={scope}
            options={(['site', 'country'] as const).map((s) => ({
              value: s,
              label: t(`countryCompliance.scope.${s}`),
            }))}
            onChange={(e) => {
              setScope(e.currentTarget.value);
              setConfirming(false);
            }}
          />
        ) : null}
        {info && scope !== info.scope && !confirming ? (
          <Button
            onClick={() => {
              setConfirming(true);
            }}
          >
            {t('countryCompliance.change')}
          </Button>
        ) : null}
        {info && confirming ? (
          <p role="alert">
            {t('countryCompliance.confirmScope', {
              client,
              scope: t(`countryCompliance.scope.${scope as 'site'}`),
            })}{' '}
            <Button
              variant="secondary"
              onClick={() => {
                setScope(info.scope);
                setConfirming(false);
              }}
            >
              {t('countryCompliance.cancel')}
            </Button>{' '}
            <Button onClick={() => void run(() => setComplianceScope(clientId, scope))}>
              {t('countryCompliance.confirm')}
            </Button>
          </p>
        ) : null}
        {outcome ? (
          <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
            {t(`countryCompliance.outcome.${outcome}`)}
          </FormMessage>
        ) : null}
      </Card>
      {info ? (
        <Card title={t('countryCompliance.records')} titleId="cc-records">
          {info.records.length === 0 ? <p>{t('countryCompliance.none')}</p> : null}
          {info.records.length > 0 ? (
            <DataTable
              caption={t('countryCompliance.records')}
              rows={info.records}
              rowId={(r) => r.id}
              columns={[
                {
                  key: 'country',
                  label: t('countryCompliance.country'),
                  render: (r) => countryName(r.countryCode, language),
                  sortValue: (r) => countryName(r.countryCode, language),
                  phone: 'title',
                },
                {
                  key: 'kind',
                  label: t('countryCompliance.kind'),
                  render: (r) => t(`countryCompliance.kind.${r.kind}`),
                  sortValue: (r) => r.kind,
                },
                {
                  key: 'status',
                  label: t('countryCompliance.status'),
                  render: (r) => t(`countryCompliance.status.${r.status}`),
                  sortValue: (r) => r.status,
                },
                {
                  key: 'reference',
                  label: t('countryCompliance.reference'),
                  render: (r) => r.reference ?? '',
                },
                {
                  key: 'date',
                  label: t('countryCompliance.date'),
                  render: (r) => <Day on={r.recordDate} />,
                  filter: (r) => dayLabel(r.recordDate, language),
                  sortValue: (r) => r.recordDate,
                },
                {
                  key: 'confirmed',
                  label: t('countryCompliance.confirmed'),
                  render: (r) =>
                    r.confirmed ? (
                      t('countryCompliance.yes')
                    ) : (
                      <Button
                        size="sm"
                        aria-label={`${t('countryCompliance.confirm')}: ${countryName(r.countryCode, language)} ${t(`countryCompliance.kind.${r.kind}`)}`}
                        onClick={() => void run(() => confirmCountryRecord(r.id))}
                      >
                        {t('countryCompliance.aiProposal')}
                      </Button>
                    ),
                },
              ]}
            />
          ) : null}
          <FormButton label={t('countryCompliance.add')}>
            {(close) => (
              <Form onSubmit={() => save(close)}>
                {input('country', { maxLength: 2 })}
                {pick('kind', ['dpia', 'lpa'])}
                {pick('status', STATUSES)}
                {input('reference')}
                {input('date', { type: 'date' })}
                <div>
                  <Button type="submit">{t('countryCompliance.save')}</Button>
                </div>
              </Form>
            )}
          </FormButton>
        </Card>
      ) : null}
    </>
  );
}
