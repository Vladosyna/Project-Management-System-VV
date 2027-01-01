// E12 AC2, PC AC1 (Vlad, 1 Jan 2027): the site page of the store of one job, as the project manager showed it. What the market
// answered is shown as written; the firewall lines are the ones its market sees.
import { useEffect, useState } from 'react';
import { Card, FormMessage, useI18n } from '@ocs/ui';
import { loadPartnerStore, type PartnerJob, type PartnerStorePage } from '../api.ts';
import { dayLabel } from '../dates.ts';
import { SitePageRows } from './site-page-rows.tsx';

export function CabinetStore({ job }: { job: PartnerJob }) {
  const { t, language } = useI18n();
  const [page, setPage] = useState<PartnerStorePage | 'none' | 'failed' | null>(null);
  useEffect(() => {
    let active = true;
    loadPartnerStore(job.id).then(
      (r) => {
        if (active) setPage(r?.page ?? 'none');
      },
      () => {
        if (active) setPage('failed');
      },
    );
    return () => {
      active = false;
    };
  }, [job.id]);
  if (page === null) return <p>{t('common.loading')}</p>;
  if (page === 'failed') return <FormMessage tone="error">{t('installerPage.failed')}</FormMessage>;
  if (page === 'none') return <p>{t('cabinet.store.none')}</p>;
  const open = t('installerPage.toConfirm');
  const parts: [string, (readonly [string, string])[]][] = [
    [t('installerPage.devices'), page.devices.map((d) => [d.item, String(d.count)] as const)],
    [t('installerPage.site'), page.facts.map((f) => [f.label, f.answer ?? open] as const)],
    [
      t('installerPage.network'),
      page.firewall.map(
        (l) =>
          [
            `${l.hosts.join(', ')} (${l.ip})`,
            t('installerPage.ports', { list: l.ports.join(', ') }),
          ] as const,
      ),
    ],
    [t('installerPage.readiness'), page.readiness.map((r) => [r.label, r.answer ?? open] as const)],
  ];
  return (
    <Card title={t('cabinet.part.store')}>
      <p>{t('cabinet.store.as', { date: dayLabel(page.shownAt.slice(0, 10), language) })}</p>
      {parts.map(([title, rows]) =>
        rows.length > 0 ? <SitePageRows key={title} title={title} rows={rows} /> : null,
      )}
      <p>{t('installerPage.contact')}</p>
    </Card>
  );
}
