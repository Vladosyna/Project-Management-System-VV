// /company-feed — D-57 (1), Vlad 1 Dec: the latest updates of all a company's projects in one feed, newest first,
// optionally for one country; each item names its project and opens it. The same items as each project's Timeline
// (staff see everything; a client only what is shown to it). Every string is an i18n key.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Card, LoadFailed, PageHeader, SelectField, TextField, useI18n } from '@ocs/ui';
import { loadCompanyFeed, loadPortfolio, type ClientSummary, type FeedItem } from '../api.ts';
import { Day } from '../day.tsx';
import { feedText } from '../feed-text.ts';
import { sourceLabel } from '../source.ts';
import { REPORT_TABS, SectionTabs } from '../section-tabs.tsx';

export function CompanyFeedPage() {
  const { t, language } = useI18n();
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [clientId, setClientId] = useState('');
  const [country, setCountry] = useState('');
  const [items, setItems] = useState<FeedItem[] | 'forbidden' | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const broken = () => {
    setFailed(true);
  };
  useEffect(() => {
    loadPortfolio().then((p) => {
      setClients(p.clients);
      setFailed(false);
    }, broken);
  }, [attempt]);
  useEffect(() => {
    if (!clientId) return;
    const code = /^[A-Z]{2}$/.test(country) ? country : undefined;
    setItems(null);
    loadCompanyFeed(clientId, code).then((page) => {
      setItems(page ? page.items : 'forbidden');
      setFailed(false);
    }, broken);
  }, [clientId, country, attempt]);

  return (
    <>
      <PageHeader eyebrow={`/ ${t('companyFeed.title')}`} title={t('companyFeed.title')} />
      <SectionTabs tabs={REPORT_TABS} section="reports" />
      <Card>
        <p>{t('companyFeed.intro')}</p>
        {failed ? (
          <LoadFailed
            onRetry={() => {
              setAttempt((n) => n + 1);
            }}
          />
        ) : null}
        <SelectField
          id="cf-client"
          label={t('companyFeed.client')}
          value={clientId}
          options={[
            { value: '', label: t('companyFeed.pickClient') },
            ...clients.map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` })),
          ]}
          onChange={(e) => {
            setClientId(e.currentTarget.value);
          }}
        />
        <TextField
          id="cf-country"
          label={t('companyFeed.country')}
          value={country}
          maxLength={2}
          onChange={(e) => {
            setCountry(e.currentTarget.value.toUpperCase());
          }}
        />
      </Card>
      {items === 'forbidden' ? <p>{t('companyFeed.forbidden')}</p> : null}
      {Array.isArray(items) ? (
        <Card title={t('companyFeed.latest')} titleId="cf-latest">
          {items.length === 0 ? <p>{t('companyFeed.empty')}</p> : null}
          <ul className="ocs-board__list">
            {items.map((item) => (
              <li key={`${item.kind}-${item.id}-${item.project.siteId}`} className="ocs-board__card">
                <div className="ocs-board__meta">
                  <Day on={item.at} /> · {t(`site.kind.${item.kind}`)} ·{' '}
                  <Link to="/sites/$siteId" params={{ siteId: item.project.siteId }}>
                    {item.project.projectId ?? t('companyFeed.project')}
                  </Link>
                </div>
                <div className="ocs-board__title">{feedText(t, item, language, item.project.projectId)}</div>
                <div className="ocs-board__meta">{sourceLabel(t, item.source)}</div>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
