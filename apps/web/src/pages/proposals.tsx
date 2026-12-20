// /proposals — issue 295 (D-58 steps 3–4): one place for everything that waits for a person to confirm. First the
// open AI proposals of every store the person may see, decided here; then every other kind of record not yet
// confirmed (commercial records, country DPIA/LPA, installer quotes, invoices and documents, files, shipments,
// suggested form answers), counted per client and store, each linking to the page where it is confirmed.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Card, PageHeader, useI18n } from '@ocs/ui';
import {
  loadConfirmations,
  loadPortfolio,
  type ClientSummary,
  type Confirmation,
  type SiteSummary,
} from '../api.ts';
import type { MessageKey } from '@ocs/i18n';
import { AiProposalList } from './site-ai-proposals.tsx';

/** Where each kind is confirmed: a store tab when the record has a store, otherwise a list page. */
const STORE_TAB: Record<string, string> = {
  commercial: 'commercial',
  supplierInvoice: 'technical',
  file: 'files',
};
const PAGE: Record<string, string> = {
  countryCompliance: '/country-compliance',
  installerQuote: '/installation-costs',
  installerDocument: '/installation-costs',
  shipment: '/shipments',
  formAnswer: '/sites',
};

export function ProposalsPage() {
  const { t } = useI18n();
  const [version, setVersion] = useState(0);
  const [rows, setRows] = useState<Confirmation[] | null>(null);
  const [names, setNames] = useState<{ clients: ClientSummary[]; sites: SiteSummary[] }>({
    clients: [],
    sites: [],
  });
  useEffect(() => {
    void Promise.all([loadConfirmations().catch(() => null), loadPortfolio().catch(() => null)]).then(
      ([c, p]) => {
        setRows(c ?? []);
        if (p) setNames(p);
      },
    );
  }, [version]);
  const client = (id: string) => names.clients.find((c) => c.id === id)?.shortCode ?? '';
  const site = (id: string) => names.sites.find((s) => s.id === id);
  const target = (r: Confirmation) => {
    const s = r.siteId ? site(r.siteId) : undefined;
    const tab = STORE_TAB[r.kind];
    if (s && tab) {
      return (
        <Link to="/sites/$siteId/$tab" params={{ siteId: s.id, tab }}>
          {s.projectId}
        </Link>
      );
    }
    return <Link to={PAGE[r.kind] ?? '/'}>{client(r.clientId)}</Link>;
  };
  return (
    <>
      <PageHeader eyebrow={`/ ${t('proposals.title')}`} title={t('proposals.title')} />
      <p>{t('proposals.intro')}</p>
      <AiProposalList
        onDecided={() => {
          setVersion((n) => n + 1);
        }}
      />
      <Card title={t('proposals.confirm')} titleId="proposals-confirm">
        {rows === null ? <p>{t('common.loading')}</p> : null}
        {rows?.length === 0 ? <p>{t('proposals.none')}</p> : null}
        <ul aria-label={t('proposals.confirm')}>
          {(rows ?? []).map((r) => (
            <li key={`${r.kind}:${r.clientId}:${r.siteId ?? ''}`}>
              {target(r)} — {t(`proposals.kind.${r.kind}` as MessageKey, { n: String(r.n) })}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
