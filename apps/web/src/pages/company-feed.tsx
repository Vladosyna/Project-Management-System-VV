// /company-feed — D-57 (1), Vlad 1 Dec: the latest updates of all a company's projects in one feed, newest first,
// optionally for one country; each item names its project and opens it. The same items as each project's Timeline
// (staff see everything; a client only what is shown to it). Every string is an i18n key.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Card, PageHeader, SelectField, TextField, useI18n } from '@ocs/ui';
import { loadCompanyFeed, loadPortfolio, type ClientSummary, type FeedItem } from '../api.ts';
import { sourceLabel } from '../source.ts';
import { REPORT_TABS, SectionTabs } from '../section-tabs.tsx';

export function CompanyFeedPage() {
  const { t } = useI18n();
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [clientId, setClientId] = useState('');
  const [country, setCountry] = useState('');
  const [items, setItems] = useState<FeedItem[] | 'forbidden' | null>(null);
  useEffect(() => {
    void loadPortfolio().then((p) => {
      setClients(p.clients);
    });
  }, []);
  useEffect(() => {
    if (!clientId) return;
    const code = /^[A-Z]{2}$/.test(country) ? country : undefined;
    void loadCompanyFeed(clientId, code).then((page) => {
      setItems(page ? page.items : 'forbidden');
    });
  }, [clientId, country]);

  return (
    <>
      <PageHeader eyebrow={`/ ${t('companyFeed.title')}`} title={t('companyFeed.title')} />
      <SectionTabs tabs={REPORT_TABS} section="reports" />
      <Card>
        <p>{t('companyFeed.intro')}</p>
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
                  {item.at.slice(0, 10)} · {t(`site.kind.${item.kind}`)} ·{' '}
                  <Link to="/sites/$siteId" params={{ siteId: item.project.siteId }}>
                    {item.project.projectId ?? t('companyFeed.project')}
                  </Link>
                </div>
                <div className="ocs-board__title">{item.text}</div>
                <div className="ocs-board__meta">{sourceLabel(t, item.source)}</div>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
