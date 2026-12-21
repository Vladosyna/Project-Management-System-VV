// /proposals — issue 295 (D-58 steps 3–4): one place for everything that waits for a person. First the open AI
// proposals of every store the person may see; then every other record not yet confirmed (commercial records, country
// DPIA/LPA, installer quotes, invoices and documents, files, shipments, suggested form answers), one line each,
// confirmed here with the same command as on its own page, or opened there. Every string is an i18n key.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Button, Card, PageHeader, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import {
  canConfirmHere,
  confirmPending,
  loadConfirmations,
  loadPortfolio,
  type ClientSummary,
  type Confirmation,
  type SiteSummary,
} from '../api.ts';
import { AiProposalList } from './site-ai-proposals.tsx';

/** Where each kind lives: a store tab when the record has a store, otherwise a list page. */
const STORE_TAB: Record<string, string> = {
  commercial: 'commercial',
  supplierInvoice: 'technical',
  file: 'files',
  formAnswer: 'forms',
};
const PAGE: Record<string, string> = {
  countryCompliance: '/country-compliance',
  installerQuote: '/installation-costs',
  installerDocument: '/installation-costs',
  shipment: '/shipments',
};

export function ProposalsPage() {
  const { t } = useI18n();
  const [version, setVersion] = useState(0);
  const [rows, setRows] = useState<Confirmation[] | null>(null);
  const [names, setNames] = useState<{ clients: ClientSummary[]; sites: SiteSummary[] }>({
    clients: [],
    sites: [],
  });
  const [failed, setFailed] = useState<Record<string, MessageKey>>({});
  useEffect(() => {
    void Promise.all([loadConfirmations().catch(() => null), loadPortfolio().catch(() => null)]).then(
      ([c, p]) => {
        setRows(c ?? []);
        if (p) setNames(p);
      },
    );
  }, [version]);
  const client = (id: string) => names.clients.find((c) => c.id === id)?.shortCode ?? '';
  const target = (r: Confirmation) => {
    const s = names.sites.find((x) => x.id === r.siteId);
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
  const confirm = async (r: Confirmation) => {
    const outcome = await confirmPending(r.kind, r.id).catch(() => 'refused' as const);
    if (outcome === 'ok') setVersion((n) => n + 1);
    else
      setFailed((f) => ({
        ...f,
        [r.id]: outcome === 'forbidden' ? 'proposals.forbidden' : 'proposals.refused',
      }));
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
          {(rows ?? []).map((r) => {
            const what = t(`proposals.kind.${r.kind}` as MessageKey);
            const error = failed[r.id];
            return (
              <li key={`${r.kind}:${r.id}`}>
                {target(r)} — {what}: {r.label}{' '}
                {canConfirmHere(r.kind) ? (
                  <Button
                    aria-label={`${t('proposals.confirmOne')}: ${r.label}`}
                    onClick={() => void confirm(r)}
                  >
                    {t('proposals.confirmOne')}
                  </Button>
                ) : (
                  t('proposals.decideThere')
                )}
                {error ? <span role="alert"> {t(error)}</span> : null}
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}
