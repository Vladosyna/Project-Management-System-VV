// /client-overview — D-54 (E11 AC1): the Friday report is the client's project overview, for one country or the whole
// client. The sheet holds only what the client may read: store names, dates, gate names, client titles; never an internal
// title, owner, internal ETA or partner name. What staff should mend first stands beside it and is never printed. A
// person sends it; OCS sends nothing (CLAUDE.md §3 rule 4). Every string is an i18n key.
import { useEffect, useState } from 'react';
import { Button, Card, LoadFailed, PageHeader, SelectField, useI18n } from '@ocs/ui';
import {
  loadCases,
  loadPortfolio,
  loadProgrammeTracker,
  type CaseRow,
  type ClientSummary,
  type ProgrammeTrackerRow,
} from '../api.ts';
import { countryName } from '../dates.ts';
import { ClientReportSheet } from './client-report-sheet.tsx';
import { useReportClient } from '../report-client.ts';
import { REPORT_TABS, SectionTabs } from '../section-tabs.tsx';

interface Data {
  readonly rows: readonly ProgrammeTrackerRow[] | undefined;
  /** Undefined when the role may not see cases. */
  readonly cases: readonly CaseRow[] | undefined;
}

export function ClientOverviewPage() {
  const { t } = useI18n();
  const [clients, setClients] = useState<readonly ClientSummary[]>([]);
  const [clientId, setClientId] = useReportClient(clients);
  const [country, setCountry] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setFailed(false);
    setData(null);
    const load = async () => {
      if (!clientId) {
        const { clients: all } = await loadPortfolio();
        if (active) setClients(all);
        return;
      }
      const [rows, cases] = await Promise.all([loadProgrammeTracker({ clientId }), loadCases()]);
      if (active) setData({ rows, cases });
    };
    load().catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
    };
  }, [clientId, attempt]);
  const client = clients.find((c) => c.id === clientId);
  const { language } = useI18n();
  const codes = [
    ...new Set((data?.rows ?? []).filter((r) => r.status !== 'closed').map((r) => r.countryCode)),
  ];
  return (
    <>
      <div className="ocs-no-print ocs-stack">
        <PageHeader
          eyebrow=""
          title={t('clientOverview.title')}
          actions={
            client && data?.rows ? (
              <Button
                variant="primary"
                onClick={() => {
                  window.print();
                }}
              >
                {t('clientOverview.print')}
              </Button>
            ) : null
          }
        />
        <SectionTabs tabs={REPORT_TABS} section="reports" />
        <Card>
          <p>{t('clientOverview.intro')}</p>
          <SelectField
            id="co-client"
            label={t('clientOverview.client')}
            value={clientId}
            options={[
              { value: '', label: t('clientOverview.pickClient') },
              ...clients.map((c) => ({
                value: c.id,
                label: `${c.shortCode} — ${c.name}`,
              })),
            ]}
            onChange={(e) => {
              setCountry('');
              setClientId(e.currentTarget.value);
            }}
          />
          <SelectField
            id="co-country"
            label={t('clientOverview.country')}
            value={country}
            options={[
              { value: '', label: t('clientOverview.allCountries') },
              ...codes.map((c) => ({
                value: c,
                label: countryName(c, language),
              })),
            ]}
            onChange={(e) => {
              setCountry(e.currentTarget.value);
            }}
          />
          {failed ? (
            <LoadFailed
              onRetry={() => {
                setAttempt((n) => n + 1);
              }}
            />
          ) : null}
          {clientId && !data && !failed ? <p role="status">{t('common.loading')}</p> : null}
          {data && !data.rows ? <p>{t('clientOverview.noAccess')}</p> : null}
        </Card>
      </div>
      {client && data?.rows ? (
        <ClientReportSheet client={client} rows={data.rows} cases={data.cases} country={country} />
      ) : null}
    </>
  );
}
