// /country-compliance — P4 (D-45 (3)(4)): a client's DPIA and LPA per country. Some clients agree them once per country
// (then one country record covers every store there), others per store (then they stay on each store's Commercial tab).
// A director sets which; staff record the country DPIA / LPA, and an AI agent's entry waits for a person to confirm.
// The agent's technical name is never shown, only "AI proposal" (review of #197). Every string is an i18n key.
import { useEffect, useState } from 'react';
import { Button, Card, Form, FormMessage, PageHeader, SelectField, TextField, useI18n } from '@ocs/ui';
import {
  confirmCountryRecord,
  loadCountryCompliance,
  loadPortfolio,
  proposeCountryRecord,
  setComplianceScope,
  type ClientSummary,
  type CountryCompliance,
} from '../api.ts';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';
const STATUSES = ['pending', 'approved', 'rejected'] as const;
const EMPTY = { country: '', kind: 'dpia', status: 'pending', reference: '', date: '' };

export function CountryCompliancePage() {
  const { t } = useI18n();
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [clientId, setClientId] = useState('');
  const [data, setData] = useState<CountryCompliance | 'forbidden' | 'failed' | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [reload, setReload] = useState(0);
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
      },
      () => {
        setData('failed');
      },
    );
  }, [clientId, reload]);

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
  const field = (key: keyof typeof EMPTY) => (e: { currentTarget: { value: string } }) => {
    setForm({ ...form, [key]: e.currentTarget.value });
  };
  const save = () =>
    run(() =>
      proposeCountryRecord(clientId, {
        countryCode: form.country.trim().toUpperCase(),
        kind: form.kind,
        status: form.status,
        recordDate: form.date,
        ...(form.reference.trim() ? { reference: form.reference.trim() } : {}),
      }),
    );
  const info = typeof data === 'object' && data !== null ? data : null;

  return (
    <>
      <PageHeader eyebrow={`/ ${t('countryCompliance.title')}`} title={t('countryCompliance.title')} />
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
            value={info.scope}
            options={(['site', 'country'] as const).map((s) => ({
              value: s,
              label: t(`countryCompliance.scope.${s}`),
            }))}
            onChange={(e) => {
              const scope = e.currentTarget.value;
              void run(() => setComplianceScope(clientId, scope));
            }}
          />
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
            <table className="ocs-table">
              <thead>
                <tr>
                  <th scope="col">{t('countryCompliance.country')}</th>
                  <th scope="col">{t('countryCompliance.kind')}</th>
                  <th scope="col">{t('countryCompliance.status')}</th>
                  <th scope="col">{t('countryCompliance.reference')}</th>
                  <th scope="col">{t('countryCompliance.date')}</th>
                  <th scope="col">{t('countryCompliance.confirmed')}</th>
                </tr>
              </thead>
              <tbody>
                {info.records.map((r) => (
                  <tr key={r.id}>
                    <td>{r.countryCode}</td>
                    <td>{t(`countryCompliance.kind.${r.kind}`)}</td>
                    <td>{t(`countryCompliance.status.${r.status}`)}</td>
                    <td>{r.reference ?? ''}</td>
                    <td>{r.recordDate}</td>
                    <td>
                      {r.confirmed ? (
                        t('countryCompliance.yes')
                      ) : (
                        <Button
                          variant="secondary"
                          aria-label={`${t('countryCompliance.confirm')}: ${r.countryCode} ${t(`countryCompliance.kind.${r.kind}`)}`}
                          onClick={() => void run(() => confirmCountryRecord(r.id))}
                        >
                          {t('countryCompliance.aiProposal')}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          <Form onSubmit={save}>
            <h3>{t('countryCompliance.add')}</h3>
            <TextField
              id="cc-country"
              label={t('countryCompliance.country')}
              maxLength={2}
              value={form.country}
              onChange={field('country')}
            />
            <SelectField
              id="cc-kind"
              label={t('countryCompliance.kind')}
              value={form.kind}
              options={(['dpia', 'lpa'] as const).map((k) => ({
                value: k,
                label: t(`countryCompliance.kind.${k}`),
              }))}
              onChange={field('kind')}
            />
            <SelectField
              id="cc-status"
              label={t('countryCompliance.status')}
              value={form.status}
              options={STATUSES.map((s) => ({ value: s, label: t(`countryCompliance.status.${s}`) }))}
              onChange={field('status')}
            />
            <TextField
              id="cc-reference"
              label={t('countryCompliance.reference')}
              value={form.reference}
              onChange={field('reference')}
            />
            <TextField
              id="cc-date"
              type="date"
              label={t('countryCompliance.date')}
              value={form.date}
              onChange={field('date')}
            />
            <div>
              <Button type="submit">{t('countryCompliance.save')}</Button>
            </div>
          </Form>
        </Card>
      ) : null}
    </>
  );
}
