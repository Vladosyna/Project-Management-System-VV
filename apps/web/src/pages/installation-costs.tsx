// /installation-costs — D-66 (3), (5): one market's installer quotes and invoices and, per store, the quoted and
// invoiced share in EUR, the difference, the visit outcome and R42 (invoice above quote). Confirm for a document an AI
// agent proposed (a person only). Internal: installer names never reach a client (rule 5). Every string is an i18n key.
import { Link } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Button,
  DataTable,
  FilterBar,
  FormMessage,
  LoadFailed,
  PageHeader,
  StatusChip,
  useI18n,
} from '@ocs/ui';
import {
  installerWrite,
  loadCommercialPortfolio,
  loadInstallerPartners,
  loadMarketCosts,
  loadPortfolio,
  type ClientSummary,
  type CommercialPortfolioRow,
  type MarketCosts,
  type SiteSummary,
} from '../api.ts';
import { Day } from '../day.tsx';
import { partnersForMarket, type PartnerChoice } from '../partners-for-market.ts';
import { InstallerDocumentForm } from './installer-document-form.tsx';
import { countryName } from '../dates.ts';
import { COMMERCIAL_TABS, SectionTabs } from '../section-tabs.tsx';
import { loadPart } from '../load-part.ts';
import { poLessInstaller } from '../po-less-installer.ts';
import { useAddress } from '../use-address.ts';
import { WithPanel } from '../with-panel.tsx';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'rule' | 'conflict' | 'failed';

export function InstallationCostsPage() {
  const { t, language } = useI18n();
  const address = useAddress();
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [sites, setSites] = useState<SiteSummary[]>([]);
  const [partnerList, setPartnerList] = useState<PartnerChoice[]>([]);
  const partners = useMemo(() => new Map(partnerList.map((p) => [p.id, p.name])), [partnerList]);
  const [open, setOpen] = useState(false);
  const clientId = address.get('client') || (clients[0]?.id ?? '');
  const [costs, setCosts] = useState<MarketCosts | 'forbidden' | 'failed' | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [tick, setTick] = useState(0);
  /** Null: not read, so nothing is said about POs. */
  const [ordered, setOrdered] = useState<readonly CommercialPortfolioRow[] | null>(null);

  useEffect(() => {
    loadPortfolio().then(
      (p) => {
        setClients(p.clients);
        setSites(p.sites);
      },
      () => {
        setCosts('failed');
      },
    );
    void loadPart(loadCommercialPortfolio(), undefined).then((r) => {
      setOrdered(r.value ?? null);
    });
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
  const asked = address.get('country');
  const country = countries.includes(asked) ? asked : (countries[0] ?? '');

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

  const left = costs && typeof costs === 'object' && ordered ? poLessInstaller(costs.stores, ordered) : null;

  return (
    <>
      <PageHeader
        eyebrow=""
        title={t('installationCosts.title')}
        actions={
          costs !== null && typeof costs === 'object' ? (
            <Button
              variant="primary"
              onClick={() => {
                setOpen(true);
              }}
            >
              {t('installationCosts.form.title')}
            </Button>
          ) : null
        }
      />
      <SectionTabs tabs={COMMERCIAL_TABS} section="commercial" />
      <p className="ocs-page-note">{t('installationCosts.intro')}</p>
      <FilterBar
        value={{ client: clientId, country }}
        onChange={(change) => {
          address.set({ ...change, ...('client' in change ? { country: '' } : {}) });
        }}
        filters={[
          {
            key: 'client',
            label: t('installationCosts.client'),
            required: true,
            options: clients.map((c) => ({ value: c.id, label: c.name })),
          },
          {
            key: 'country',
            label: t('installationCosts.country'),
            required: true,
            options: countries.map((c) => ({ value: c, label: countryName(c, language) })),
          },
        ]}
      />
      {costs === null && country !== '' ? <p>{t('common.loading')}</p> : null}
      {costs === 'forbidden' ? <p>{t('installationCosts.noAccess')}</p> : null}
      {costs === 'failed' ? (
        <LoadFailed
          onRetry={() => {
            setTick((n) => n + 1);
          }}
        />
      ) : null}
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
          {t(`installers.outcome.${outcome}`)}
        </FormMessage>
      ) : null}
      {costs !== null && typeof costs === 'object' ? (
        <WithPanel
          open={open}
          title={t('installationCosts.form.title')}
          onClose={() => {
            setOpen(false);
          }}
          panel={
            <InstallerDocumentForm
              key={`${clientId}-${country}`}
              clientId={clientId}
              countryCode={country}
              stores={sites.filter((s) => s.clientId === clientId && s.countryCode === country)}
              partners={partnersForMarket(partnerList, country, language)}
              documents={costs.documents}
              onDone={() => {
                setTick((n) => n + 1);
              }}
            />
          }
        >
          <h2>{t('installationCosts.perStore')}</h2>
          {gaps > 0 ? <p role="status">{t('installationCosts.gaps', { count: String(gaps) })}</p> : null}
          {left && left.total.stores > 0 ? (
            <p>
              {t('installationCosts.leftTotal', { ...left.total, stores: String(left.total.stores) })}{' '}
              <span className="ocs-muted">{t('installationCosts.leftHint')}</span>
            </p>
          ) : null}
          {costs.stores.length === 0 ? (
            <p>{t('installationCosts.none')}</p>
          ) : (
            <DataTable
              caption={t('installationCosts.perStore')}
              rows={costs.stores}
              rowId={(s) => s.siteId}
              columns={[
                {
                  key: 'project',
                  label: t('commercial.overview.project'),
                  phone: 'title',
                  sortValue: (s) => s.projectId,
                  render: (s) => (
                    <Link to="/sites/$siteId/$tab" params={{ siteId: s.siteId, tab: 'technical' }}>
                      {s.projectId}
                    </Link>
                  ),
                },
                {
                  key: 'quoted',
                  label: t('installationCosts.quoted'),
                  align: 'end',
                  render: (s) => s.quotedEur ?? '—',
                },
                {
                  key: 'invoiced',
                  label: t('installationCosts.invoiced'),
                  align: 'end',
                  render: (s) => s.invoicedEur ?? '—',
                },
                {
                  key: 'difference',
                  label: t('installationCosts.difference'),
                  align: 'end',
                  sortValue: (s) => Number(s.differenceEur ?? 0),
                  render: (s) => (
                    <>
                      {s.differenceEur ?? '—'}
                      {s.aboveQuote ? (
                        <>
                          {' '}
                          <StatusChip tone="breach">{t('installationCosts.aboveQuote')}</StatusChip>
                        </>
                      ) : null}
                    </>
                  ),
                },
                ...(left
                  ? [
                      {
                        key: 'po',
                        label: t('installationCosts.po'),
                        align: 'end' as const,
                        sortValue: (s: MarketCosts['stores'][number]) =>
                          Number(left.stores.get(s.siteId)?.po ?? 0),
                        render: (s: MarketCosts['stores'][number]) => left.stores.get(s.siteId)?.po ?? '—',
                      },
                      {
                        key: 'left',
                        label: t('installationCosts.left'),
                        align: 'end' as const,
                        sortValue: (s: MarketCosts['stores'][number]) =>
                          Number(left.stores.get(s.siteId)?.left ?? 0),
                        render: (s: MarketCosts['stores'][number]) => {
                          const v = left.stores.get(s.siteId)?.left ?? null;
                          return v?.startsWith('-') ? <StatusChip tone="breach">{v}</StatusChip> : (v ?? '—');
                        },
                      },
                    ]
                  : []),
                {
                  key: 'outcome',
                  label: t('installationCosts.outcome'),
                  render: (s) => (s.outcome ? t(`installationCosts.outcome.${s.outcome}`) : '—'),
                },
                {
                  key: 'plan',
                  label: t('installationCosts.plan'),
                  render: (s) => (
                    <>
                      <Day on={s.plannedInstallationDate} />
                      {s.planGap ? (
                        <>
                          {' '}
                          <StatusChip tone="risk">{t(`installationCosts.gap.${s.planGap}`)}</StatusChip>
                        </>
                      ) : null}
                    </>
                  ),
                },
              ]}
            />
          )}
          <h2>{t('installationCosts.documents')}</h2>
          {costs.documents.length === 0 ? (
            <p>{t('installationCosts.none')}</p>
          ) : (
            <DataTable
              caption={t('installationCosts.documents')}
              rows={costs.documents}
              rowId={(d) => d.id}
              columns={[
                {
                  key: 'reference',
                  label: t('installationCosts.reference'),
                  phone: 'title',
                  render: (d) => (
                    <>
                      {d.reference} · <Day on={d.documentDate} />
                    </>
                  ),
                },
                {
                  key: 'kind',
                  label: t('installationCosts.kind'),
                  render: (d) => t(`installationCosts.kind.${d.kind}`),
                },
                {
                  key: 'installer',
                  label: t('installationCosts.installer'),
                  render: (d) => partners.get(d.partnerId) ?? '—',
                },
                {
                  key: 'amount',
                  label: t('installationCosts.amount'),
                  align: 'end',
                  render: (d) =>
                    `${d.amount} ${d.currency}${d.currency === 'EUR' ? '' : ` · ${d.eurAmount} EUR`}`,
                },
                {
                  key: 'stores',
                  label: t('installationCosts.stores'),
                  render: (d) =>
                    `${String(d.stores)}${d.fromJob ? ` · ${t('installationCosts.fromJob')}` : ''}`,
                },
                {
                  key: 'state',
                  label: t('installationCosts.state'),
                  render: (d) =>
                    d.confirmed ? (
                      t('installationCosts.confirmed')
                    ) : (
                      <Button size="sm" onClick={() => void confirm(d.id)}>
                        {t('commercial.confirm')}
                      </Button>
                    ),
                },
              ]}
            />
          )}
        </WithPanel>
      ) : null}
    </>
  );
}
