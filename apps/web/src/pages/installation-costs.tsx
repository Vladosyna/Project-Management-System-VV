// /installation-costs — D-66 (3), (5): one market's installer quotes and invoices and, per store, the quoted and
// invoiced share in EUR, the difference, the visit outcome and R42 (invoice above quote). Confirm for a document an AI
// agent proposed (a person only). Internal: installer names never reach a client (rule 5). Every string is an i18n key.
import { Link } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { Button, Card, FormMessage, PageHeader, SelectField, useI18n } from '@ocs/ui';
import {
  installerWrite,
  loadInstallerPartners,
  loadMarketCosts,
  loadPortfolio,
  type ClientSummary,
  type MarketCosts,
  type SiteSummary,
} from '../api.ts';
import { Day } from '../day.tsx';
import { InstallerDocumentForm } from './installer-document-form.tsx';
import { COMMERCIAL_TABS, SectionTabs } from '../section-tabs.tsx';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'rule' | 'conflict' | 'failed';

export function InstallationCostsPage() {
  const { t } = useI18n();
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [sites, setSites] = useState<SiteSummary[]>([]);
  const [partnerList, setPartnerList] = useState<{ id: string; name: string; countryCode: string }[]>([]);
  const partners = useMemo(() => new Map(partnerList.map((p) => [p.id, p.name])), [partnerList]);
  const [clientId, setClientId] = useState('');
  const [country, setCountry] = useState('');
  const [costs, setCosts] = useState<MarketCosts | 'forbidden' | 'failed' | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    loadPortfolio().then(
      (p) => {
        setClients(p.clients);
        setSites(p.sites);
        setClientId(p.clients[0]?.id ?? '');
      },
      () => {
        setCosts('failed');
      },
    );
    loadInstallerPartners().then(
      (ps) => {
        setPartnerList(ps);
      },
      () => undefined,
    );
  }, []);

  const countries = useMemo(
    () => [...new Set(sites.filter((s) => s.clientId === clientId).map((s) => s.countryCode))].sort(),
    [sites, clientId],
  );
  useEffect(() => {
    setCountry((c) => (countries.includes(c) ? c : (countries[0] ?? '')));
  }, [countries]);

  useEffect(() => {
    if (clientId === '' || country === '') return;
    setCosts(null);
    loadMarketCosts(clientId, country).then(
      (r) => {
        setCosts(r ?? 'forbidden');
      },
      () => {
        setCosts('failed');
      },
    );
  }, [clientId, country, tick]);

  const confirm = (id: string) =>
    installerWrite(`installer-documents/${encodeURIComponent(id)}/confirm`, {}).then(
      (r) => {
        setOutcome(r);
        if (r === 'ok') setTick((n) => n + 1);
      },
      () => {
        setOutcome('failed');
      },
    );

  const gaps = costs && typeof costs === 'object' ? costs.stores.filter((s) => s.planGap !== null).length : 0;

  return (
    <>
      <PageHeader eyebrow={`/ ${t('commercial.title')}`} title={t('installationCosts.title')} />
      <SectionTabs tabs={COMMERCIAL_TABS} section="commercial" />
      <Card>
        <p>{t('installationCosts.intro')}</p>
        <div className="ocs-stack">
          <SelectField
            id="costs-client"
            label={t('installationCosts.client')}
            value={clientId}
            onChange={(e) => {
              setClientId(e.currentTarget.value);
            }}
            options={clients.map((c) => ({ value: c.id, label: c.name }))}
          />
          <SelectField
            id="costs-country"
            label={t('installationCosts.country')}
            value={country}
            onChange={(e) => {
              setCountry(e.currentTarget.value);
            }}
            options={countries.map((c) => ({ value: c, label: c }))}
          />
        </div>
        {costs === null && country !== '' ? <p>{t('common.loading')}</p> : null}
        {costs === 'forbidden' ? <p>{t('installationCosts.noAccess')}</p> : null}
        {costs === 'failed' ? <FormMessage tone="error">{t('installationCosts.failed')}</FormMessage> : null}
        {outcome ? (
          <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
            {t(`installers.outcome.${outcome}`)}
          </FormMessage>
        ) : null}
        {costs !== null && typeof costs === 'object' ? (
          <>
            <h2>{t('installationCosts.documents')}</h2>
            {costs.documents.length === 0 ? <p>{t('installationCosts.none')}</p> : null}
            {costs.documents.length > 0 ? (
              <table className="ocs-table">
                <thead>
                  <tr>
                    <th scope="col">{t('installationCosts.kind')}</th>
                    <th scope="col">{t('installationCosts.reference')}</th>
                    <th scope="col">{t('installationCosts.installer')}</th>
                    <th scope="col">{t('installationCosts.amount')}</th>
                    <th scope="col">{t('installationCosts.stores')}</th>
                    <th scope="col">{t('installationCosts.state')}</th>
                  </tr>
                </thead>
                <tbody>
                  {costs.documents.map((d) => (
                    <tr key={d.id}>
                      <td>{t(`installationCosts.kind.${d.kind}`)}</td>
                      <td>
                        {d.reference} · <Day on={d.documentDate} />
                      </td>
                      <td>{partners.get(d.partnerId) ?? '—'}</td>
                      <td>
                        {d.amount} {d.currency}
                        {d.currency === 'EUR' ? '' : ` · ${d.eurAmount} EUR`}
                      </td>
                      <td>
                        {String(d.stores)}
                        {d.fromJob ? ` · ${t('installationCosts.fromJob')}` : ''}
                      </td>
                      <td>
                        {d.confirmed ? (
                          t('installationCosts.confirmed')
                        ) : (
                          <Button variant="secondary" onClick={() => void confirm(d.id)}>
                            {t('commercial.confirm')}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            <InstallerDocumentForm
              key={`${clientId}-${country}`}
              clientId={clientId}
              countryCode={country}
              stores={sites.filter((s) => s.clientId === clientId && s.countryCode === country)}
              partners={partnerList.filter((p) => p.countryCode === country)}
              documents={costs.documents}
              onDone={() => {
                setTick((n) => n + 1);
              }}
            />
            <h2>{t('installationCosts.perStore')}</h2>
            {costs.stores.length === 0 ? <p>{t('installationCosts.none')}</p> : null}
            {gaps > 0 ? <p role="status">{t('installationCosts.gaps', { count: String(gaps) })}</p> : null}
            {costs.stores.length > 0 ? (
              <table className="ocs-table">
                <thead>
                  <tr>
                    <th scope="col">{t('commercial.overview.project')}</th>
                    <th scope="col">{t('installationCosts.quoted')}</th>
                    <th scope="col">{t('installationCosts.invoiced')}</th>
                    <th scope="col">{t('installationCosts.difference')}</th>
                    <th scope="col">{t('installationCosts.outcome')}</th>
                    <th scope="col">{t('installationCosts.plan')}</th>
                  </tr>
                </thead>
                <tbody>
                  {costs.stores.map((s) => (
                    <tr key={s.siteId}>
                      <td>
                        <Link to="/sites/$siteId/$tab" params={{ siteId: s.siteId, tab: 'installers' }}>
                          {s.projectId}
                        </Link>
                      </td>
                      <td>{s.quotedEur ?? '—'}</td>
                      <td>{s.invoicedEur ?? '—'}</td>
                      <td>
                        {s.differenceEur ?? '—'}
                        {s.aboveQuote ? <strong> · {t('installationCosts.aboveQuote')}</strong> : null}
                      </td>
                      <td>{s.outcome ? t(`installationCosts.outcome.${s.outcome}`) : '—'}</td>
                      <td>
                        <Day on={s.plannedInstallationDate} />
                        {s.planGap ? <strong> · {t(`installationCosts.gap.${s.planGap}`)}</strong> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </>
        ) : null}
      </Card>
    </>
  );
}
