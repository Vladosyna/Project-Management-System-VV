// /client-quotations — E15 AC2, AC4 (D-40): draft a client quotation for a batch of stores and see every quotation with
// its status. Devices come from each store's installation plan, prices and hours from the client's settings; the server
// calculates. A draft never leaves OCS by itself: a person sends it. Every string is an i18n key.
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  CheckboxGroup,
  Form,
  FormMessage,
  PageHeader,
  SelectField,
  TextField,
  useI18n,
} from '@ocs/ui';
import { loadPortfolio, loadStaff, type ClientSummary, type SiteSummary } from '../api.ts';
import { Day } from '../day.tsx';
import { draftQuotation, loadQuotations, type QuotationRow } from '../quotations-api.ts';
import { COMMERCIAL_TABS, SectionTabs } from '../section-tabs.tsx';
import { dayLabel } from '../dates.ts';

export function ClientQuotationsPage() {
  const { t, language } = useI18n();
  const [rows, setRows] = useState<QuotationRow[] | 'forbidden' | 'failed' | null>(null);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [sites, setSites] = useState<SiteSummary[]>([]);
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    loadQuotations().then(setRows, () => {
      setRows('failed');
    });
    loadPortfolio().then(
      (p) => {
        setClients(p.clients);
        setSites(p.sites);
      },
      () => {
        setRows('failed');
      },
    );
    loadStaff().then(
      (s) => {
        setNames(new Map(s.map((x) => [x.id, x.name])));
      },
      () => undefined,
    );
  }, []);
  return (
    <>
      <PageHeader eyebrow={`/ ${t('commercial.title')}`} title={t('clientQuotes.title')} />
      <SectionTabs tabs={COMMERCIAL_TABS} section="commercial" />
      {rows === null ? <p>{t('common.loading')}</p> : null}
      {rows === 'forbidden' ? <p>{t('commercial.noAccess')}</p> : null}
      {rows === 'failed' ? <FormMessage tone="error">{t('clientQuotes.failed')}</FormMessage> : null}
      {Array.isArray(rows) ? (
        <>
          <Card title={t('clientQuotes.list')} titleId="client-quotes-list">
            {rows.length === 0 ? <p>{t('clientQuotes.none')}</p> : null}
            {rows.length > 0 ? (
              <table className="ocs-table">
                <thead>
                  <tr>
                    <th scope="col">{t('commercial.col.reference')}</th>
                    <th scope="col">{t('clientQuotes.name')}</th>
                    <th scope="col">{t('commercial.col.date')}</th>
                    <th scope="col">{t('clientQuotes.stores')}</th>
                    <th scope="col">{t('commercial.col.amount')}</th>
                    <th scope="col">{t('commercial.col.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link to="/client-quotations/$quotationId" params={{ quotationId: r.id }}>
                          {r.number}
                        </Link>
                      </td>
                      <td>{r.title}</td>
                      <td>
                        <Day on={r.issueDate} />
                      </td>
                      <td title={r.stores.join(', ')}>
                        {r.stores.length === 1 ? r.stores[0] : String(r.stores.length)}
                      </td>
                      <td>{`${r.total} ${r.currency}`}</td>
                      <td>
                        {r.status === 'draft'
                          ? t('clientQuotes.draft')
                          : t('clientQuotes.sent', {
                              date: dayLabel(r.sentOn ?? '', language),
                              person: names.get(r.sentBy ?? '') ?? '—',
                            })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </Card>
          <DraftForm clients={clients} sites={sites} />
        </>
      ) : null}
    </>
  );
}

function DraftForm(props: { clients: readonly ClientSummary[]; sites: readonly SiteSummary[] }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [picked, setPicked] = useState({ client: '', country: '' });
  const [chosen, setChosen] = useState<string[]>([]);
  const [form, setForm] = useState({ title: '', date: '', scope: 'full', hours: '', reason: '' });
  const [refused, setRefused] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const clientId = picked.client || (props.clients[0]?.id ?? '');
  const countries = useMemo(
    () => [...new Set(props.sites.filter((s) => s.clientId === clientId).map((s) => s.countryCode))].sort(),
    [props.sites, clientId],
  );
  const country = countries.includes(picked.country) ? picked.country : (countries[0] ?? '');
  const stores = props.sites.filter((s) => s.clientId === clientId && s.countryCode === country);
  const pick = (next: Partial<typeof picked>) => {
    setPicked({ ...picked, ...next });
    setChosen([]);
  };
  const text = (key: 'title' | 'date' | 'hours' | 'reason', type: 'text' | 'date' = 'text') => (
    <TextField
      id={`quote-${key}`}
      type={type}
      label={t(`clientQuotes.form.${key}`)}
      value={form[key]}
      onChange={(e) => {
        setForm({ ...form, [key]: e.currentTarget.value });
      }}
    />
  );
  const submit = async () => {
    setRefused(null);
    setBusy(true);
    try {
      const r = await draftQuotation({
        clientId,
        countryCode: country,
        title: form.title.trim(),
        issueDate: form.date,
        stores: chosen.map((siteId) => ({ siteId, scope: form.scope })),
        ...(form.hours.trim() ? { quotedHours: Number(form.hours) } : {}),
        ...(form.reason.trim() ? { hoursReason: form.reason.trim() } : {}),
      });
      if ('refused' in r) setRefused(r.refused);
      else await navigate({ to: '/client-quotations/$quotationId', params: { quotationId: r.id } });
    } catch {
      setRefused('');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title={t('clientQuotes.new')} titleId="client-quotes-new">
      <p>{t('clientQuotes.intro')}</p>
      <Form onSubmit={submit}>
        <SelectField
          id="quote-client"
          label={t('installationCosts.client')}
          value={clientId}
          options={props.clients.map((c) => ({ value: c.id, label: c.name }))}
          onChange={(e) => {
            pick({ client: e.currentTarget.value });
          }}
        />
        <SelectField
          id="quote-country"
          label={t('installationCosts.country')}
          value={country}
          options={countries.map((c) => ({ value: c, label: c }))}
          onChange={(e) => {
            pick({ country: e.currentTarget.value });
          }}
        />
        {text('title')}
        {text('date', 'date')}
        <SelectField
          id="quote-scope"
          label={t('clientQuotes.form.scope')}
          value={form.scope}
          options={(['full', 'partial'] as const).map((s) => ({
            value: s,
            label: t(`clientQuotes.scope.${s}`),
          }))}
          onChange={(e) => {
            setForm({ ...form, scope: e.currentTarget.value });
          }}
        />
        <CheckboxGroup
          legend={t('clientQuotes.stores')}
          options={stores.map((s) => ({ id: s.id, label: `${s.projectId} · ${s.name}` }))}
          value={chosen}
          onChange={setChosen}
        />
        {text('hours')}
        {text('reason')}
        <Button type="submit" disabled={busy || chosen.length === 0 || !form.title.trim() || !form.date}>
          {t('clientQuotes.create', { count: String(chosen.length) })}
        </Button>
        {refused === null ? null : (
          <FormMessage tone="error">{`${t('clientQuotes.refused')} ${refused}`}</FormMessage>
        )}
      </Form>
    </Card>
  );
}
