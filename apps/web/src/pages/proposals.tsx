// /proposals — issue #295 (D-58 steps 3–4): one place to decide every open AI proposal, across all stores the person
// may see, plus the commercial records AI proposed that still wait for a person, counted per store with a link to
// that store's Commercial tab. Every string is an i18n key.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Card, PageHeader, useI18n } from '@ocs/ui';
import { loadCommercialPortfolio, type CommercialPortfolioRow } from '../api.ts';
import { AiProposalList } from './site-ai-proposals.tsx';

export function ProposalsPage() {
  const { t } = useI18n();
  const [version, setVersion] = useState(0);
  const [commercial, setCommercial] = useState<CommercialPortfolioRow[] | null>(null);
  useEffect(() => {
    void loadCommercialPortfolio()
      .catch(() => undefined)
      .then((rows) => {
        setCommercial((rows ?? []).filter((r) => r.proposals > 0));
      });
  }, [version]);
  return (
    <>
      <PageHeader eyebrow={`/ ${t('proposals.title')}`} title={t('proposals.title')} />
      <p>{t('proposals.intro')}</p>
      <AiProposalList
        onDecided={() => {
          setVersion((n) => n + 1);
        }}
      />
      <Card title={t('proposals.commercial')} titleId="proposals-commercial">
        {commercial === null ? <p>{t('common.loading')}</p> : null}
        {commercial?.length === 0 ? <p>{t('proposals.none')}</p> : null}
        <ul aria-label={t('proposals.commercial')}>
          {(commercial ?? []).map((r) => (
            <li key={r.siteId}>
              <Link to="/sites/$siteId/$tab" params={{ siteId: r.siteId, tab: 'commercial' }}>
                {r.projectId}
              </Link>{' '}
              — {t('proposals.waiting', { n: String(r.proposals) })}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
