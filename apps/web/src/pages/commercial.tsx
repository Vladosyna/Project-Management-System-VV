// /commercial — E13 overview (Vlad 26 Nov; D-69): how far the money has come, by market and by store, and what does not add
// up. Confirmed records only, in EUR; each Project ID opens that project's Commercial tab. Every string is an i18n key.
import { Link } from '@tanstack/react-router';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Card,
  DataTable,
  FilterBar,
  LoadFailed,
  PageHeader,
  ShareBar,
  StatusChip,
  useI18n,
  type StatusTone,
} from '@ocs/ui';
import {
  loadCommercialPortfolio,
  loadPortfolio,
  type ClientSummary,
  type CommercialPortfolioRow,
  type SiteSummary,
} from '../api.ts';
import { countryName } from '../dates.ts';
import { byMarket, stepsOf, totalsOf, type Totals } from '../market-amounts.ts';
import { COMMERCIAL_TABS, SectionTabs } from '../section-tabs.tsx';
import { useAddress } from '../use-address.ts';

type Agreement = 'pending' | 'approved' | 'rejected';
type Row = CommercialPortfolioRow & Pick<SiteSummary, 'countryCode' | 'clientId' | 'name'>;
interface Data {
  readonly rows: readonly Row[];
  readonly clients: readonly ClientSummary[];
}
interface Finding {
  readonly id: string;
  readonly tone: StatusTone;
  readonly what: string;
  readonly row: Row;
  readonly detail: ReactNode;
}

async function load(): Promise<Data | 'forbidden'> {
  const [amounts, portfolio] = await Promise.all([loadCommercialPortfolio(), loadPortfolio()]);
  if (!amounts) return 'forbidden';
  const sites = new Map(portfolio.sites.map((s) => [s.id, s]));
  return {
    clients: portfolio.clients,
    rows: amounts.flatMap((r) => {
      const site = sites.get(r.siteId);
      return site ? [{ ...r, countryCode: site.countryCode, clientId: site.clientId, name: site.name }] : [];
    }),
  };
}

export function CommercialPage() {
  const { t, language } = useI18n();
  const address = useAddress();
  const [data, setData] = useState<Data | 'forbidden' | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    load().then(setData, () => {
      setData('failed');
    });
  }, [version]);
  const client = address.get('client');
  const country = address.get('country');
  const loaded = data !== null && typeof data !== 'string' ? data : null;
  const ofClient = (loaded?.rows ?? []).filter((r) => !client || r.clientId === client);
  const rows = ofClient.filter((r) => !country || r.countryCode === country);
  const markets = [...byMarket(rows)].map(([code, stores]) => ({ code, stores, totals: totalsOf(stores) }));
  const largest = Math.max(...markets.map((m) => Math.max(m.totals.quoted, m.totals.ordered)), 0);
  const eur = (n: number) =>
    n.toLocaleString(language === 'zh' ? 'zh-CN' : 'en-GB', { maximumFractionDigits: 0 });
  const total = totalsOf(rows);
  const shares = (x: Totals) => {
    const s = stepsOf(x);
    return [
      { key: 'paid', label: t('commercial.overview.paid'), value: s.paid, step: 'done', text: eur(s.paid) },
      {
        key: 'invoiced',
        label: t('commercial.share.invoiced'),
        value: s.invoiced,
        step: 'next',
        text: eur(s.invoiced),
      },
      {
        key: 'ordered',
        label: t('commercial.share.ordered'),
        value: s.ordered,
        step: 'early',
        text: eur(s.ordered),
      },
      {
        key: 'quoted',
        label: t('commercial.share.quoted'),
        value: s.quoted,
        step: 'none',
        text: eur(s.quoted),
      },
    ] as const;
  };
  const findings: Finding[] = [
    ...rows.flatMap((r) =>
      r.poExceeded.map((m) => ({
        id: `${r.siteId}-${m.po}-${m.quoted}`,
        tone: 'breach' as const,
        what: t('commercial.gap.po'),
        row: r,
        detail: t('commercial.overview.poExceeded', m),
      })),
    ),
    ...rows
      .filter((r) => r.noFacts)
      .map((r) => ({
        id: `${r.siteId}-facts`,
        tone: 'risk' as const,
        what: t('commercial.gap.facts'),
        row: r,
        detail: t('commercial.overview.noFacts'),
      })),
    ...rows
      .filter((r) => r.proposals > 0)
      .map((r) => ({
        id: `${r.siteId}-proposals`,
        tone: 'wait' as const,
        what: t('commercial.overview.proposals'),
        row: r,
        detail: String(r.proposals),
      })),
  ];
  const project = (r: Row) => (
    <Link to="/sites/$siteId/$tab" params={{ siteId: r.siteId, tab: 'commercial' }}>
      {r.projectId}
    </Link>
  );
  const amount = (key: keyof Totals, label: string) => ({
    key,
    label,
    align: 'end' as const,
    sortValue: (m: (typeof markets)[number]) => m.totals[key],
    render: (m: (typeof markets)[number]) => eur(m.totals[key]),
  });
  const agreement = (x: string | null) =>
    x ? t(`commercial.status.${x as Agreement}`) : t('commercial.overview.missing');
  return (
    <>
      <PageHeader eyebrow={t('commercial.overview.intro')} title={t('commercial.title')} />
      <SectionTabs tabs={COMMERCIAL_TABS} section="commercial" />
      {data === null ? <p>{t('common.loading')}</p> : null}
      {data === 'forbidden' ? <p>{t('commercial.noAccess')}</p> : null}
      {data === 'failed' ? (
        <LoadFailed
          onRetry={() => {
            setVersion((n) => n + 1);
          }}
        />
      ) : null}
      {loaded ? (
        <div className="ocs-stack">
          <FilterBar
            value={{ client, country }}
            onChange={address.set}
            filters={[
              {
                key: 'client',
                label: t('installationCosts.client'),
                options: loaded.clients.map((c) => ({ value: c.id, label: c.name })),
              },
              {
                key: 'country',
                label: t('commercial.market'),
                options: [...byMarket(ofClient).keys()]
                  .map((c) => ({ value: c, label: countryName(c, language) }))
                  .sort((a, b) => a.label.localeCompare(b.label)),
              },
            ]}
          />
          <Card title={t('commercial.total', { eur: eur(total.quoted) })} titleId="commercial-total">
            <ShareBar
              label={t('commercial.total', { eur: eur(total.quoted) })}
              shares={shares(total)}
              legend
            />
          </Card>
          <DataTable
            caption={t('commercial.byMarket')}
            rows={markets}
            rowId={(m) => m.code}
            columns={[
              {
                key: 'market',
                label: t('commercial.market'),
                phone: 'title',
                sortValue: (m) => countryName(m.code, language),
                render: (m) => (
                  <Link to="/commercial" search={{ ...(client ? { client } : {}), country: m.code }}>
                    {countryName(m.code, language)}
                  </Link>
                ),
              },
              { key: 'stores', label: t('commercial.stores'), align: 'end', render: (m) => m.stores.length },
              {
                key: 'progress',
                label: t('commercial.progress'),
                phone: 'hide',
                render: (m) => (
                  <ShareBar label={countryName(m.code, language)} shares={shares(m.totals)} of={largest} />
                ),
              },
              amount('quoted', t('commercial.kind.client_quote')),
              amount('ordered', t('commercial.overview.po')),
              amount('invoiced', t('commercial.overview.invoiced')),
              amount('paid', t('commercial.overview.paid')),
            ]}
          />
          {findings.length > 0 ? (
            <Card title={t('commercial.gaps')} titleId="commercial-gaps" flush>
              <DataTable
                caption={t('commercial.gaps')}
                rows={findings}
                rowId={(f) => f.id}
                columns={[
                  {
                    key: 'what',
                    label: t('commercial.gap.what'),
                    render: (f) => <StatusChip tone={f.tone}>{f.what}</StatusChip>,
                  },
                  {
                    key: 'project',
                    label: t('commercial.overview.project'),
                    phone: 'title',
                    render: (f) => project(f.row),
                  },
                  { key: 'detail', label: t('commercial.gap.detail'), render: (f) => f.detail },
                ]}
              />
            </Card>
          ) : null}
          <DataTable
            caption={t('commercial.byStore')}
            rows={rows}
            rowId={(r) => r.siteId}
            columns={[
              {
                key: 'project',
                label: t('commercial.overview.project'),
                phone: 'title',
                sortValue: (r) => r.projectId,
                render: project,
              },
              {
                key: 'quoted',
                label: t('commercial.kind.client_quote'),
                sortValue: (r) => Number(r.quoteEur),
                render: (r) =>
                  r.quoteCount > 0
                    ? t('commercial.overview.poLine', { count: String(r.quoteCount), eur: r.quoteEur })
                    : '—',
              },
              {
                key: 'ordered',
                label: t('commercial.overview.po'),
                sortValue: (r) => Number(r.poEur),
                render: (r) => t('commercial.overview.poLine', { count: String(r.poCount), eur: r.poEur }),
              },
              {
                key: 'invoiced',
                label: t('commercial.overview.invoiced'),
                align: 'end',
                sortValue: (r) => Number(r.invoicedEur),
                render: (r) => t('commercial.overview.eur', { eur: r.invoicedEur }),
              },
              {
                key: 'paid',
                label: t('commercial.overview.paid'),
                align: 'end',
                sortValue: (r) => Number(r.paidEur),
                render: (r) => t('commercial.overview.eur', { eur: r.paidEur }),
              },
              {
                key: 'dpia',
                label: t('commercial.kind.dpia'),
                priority: 2,
                render: (r) => agreement(r.dpia),
              },
              {
                key: 'lpa',
                label: t('countryCompliance.kind.lpa'),
                priority: 2,
                render: (r) => agreement(r.lpa),
              },
              {
                key: 'price',
                label: t('commercial.kind.price_list'),
                priority: 3,
                align: 'end',
                render: (r) => (r.priceEur ? t('commercial.overview.eur', { eur: r.priceEur }) : '—'),
              },
            ]}
          />
        </div>
      ) : null}
    </>
  );
}
