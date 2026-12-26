// /installer-page/$siteId — E12 AC2: the site page that goes with the installer's scope of work. Print → save as PDF. The
// page is always English; what staff see around it is never printed. OCS does not send it: a person does.
import { Link } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import { translate, type MessageKey } from '@ocs/i18n';
import { Button, Card, FormMessage, PageHeader, useI18n } from '@ocs/ui';
import { loadInstallerPage, type InstallerPage } from '../api.ts';
import { countryName, dayLabel } from '../dates.ts';
import { NetworkChoice } from './network-choice.tsx';

const en = (key: MessageKey, params?: Record<string, string>) => translate('en', key, params);

function Rows(props: { title: string; rows: readonly (readonly [string, string])[] }) {
  return (
    <section>
      <h3>{props.title}</h3>
      <table className="ocs-table">
        <tbody>
          {props.rows.map(([name, value]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function InstallerPageScreen(props: { siteId: string }) {
  const { t } = useI18n();
  const [page, setPage] = useState<InstallerPage | 'forbidden' | 'failed' | null>(null);
  const load = useCallback(() => {
    loadInstallerPage(props.siteId).then(
      (p) => {
        setPage(p ?? 'forbidden');
      },
      () => {
        setPage('failed');
      },
    );
  }, [props.siteId]);
  useEffect(load, [load]);
  if (page === null) return <p>{t('common.loading')}</p>;
  if (page === 'forbidden') return <p>{t('commercial.noAccess')}</p>;
  if (page === 'failed') return <FormMessage tone="error">{t('installerPage.failed')}</FormMessage>;
  const open = en('installerPage.toConfirm');
  const print = () => {
    const before = document.title;
    document.title = `${page.projectId} ${en('installerPage.title')}`;
    window.print();
    document.title = before;
  };
  return (
    <>
      <div className="ocs-no-print">
        <PageHeader eyebrow={`/ ${t('nav.projects')}`} title={t('installerPage.title')} />
        <p>
          <Link to="/sites/$siteId/$tab" params={{ siteId: props.siteId, tab: 'installers' }}>
            {t('installerPage.back', { project: page.projectId })}
          </Link>
        </p>
        <p>{t('installerPage.intro')}</p>
        {page.facts.length === 0 ? <p role="status">{t('installerPage.noForm')}</p> : null}
        {page.missing.length > 0 ? (
          <p role="status">{t('installerPage.missing', { list: page.missing.join(', ') })}</p>
        ) : null}
        {page.firewall === null ? (
          <>
            <p role="status">{t('installerPage.noNetwork')}</p>
            <NetworkChoice clientId={page.clientId} countryCode={page.countryCode} onDone={load} />
          </>
        ) : null}
        <p>
          <Button variant="primary" onClick={print}>
            {t('weeklyReport.print')}
          </Button>
        </p>
      </div>
      <Card>
        <div lang="en" className="ocs-stack">
          <h2>{`${en('installerPage.title')} · ${page.projectId}`}</h2>
          <Rows
            title={en('installerPage.store')}
            rows={[
              [en('installerPage.name'), page.storeName],
              [en('installerPage.city'), `${page.cityName}, ${countryName(page.countryCode, 'en')}`],
              [
                en('installerPage.date'),
                page.plannedInstallationDate ? dayLabel(page.plannedInstallationDate, 'en') : open,
              ],
              ...page.jobs.map(
                (j) =>
                  [
                    en('installerPage.work'),
                    [
                      en(`installers.scope.${j.scope}`),
                      en('installerPage.sensors', { count: String(j.sensorCount) }),
                      j.sowVersion,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  ] as const,
              ),
            ]}
          />
          <Rows
            title={en('installerPage.devices')}
            rows={
              page.devices.length > 0
                ? page.devices.map((d) => [d.item, String(d.count)] as const)
                : [[en('installerPage.devices'), open]]
            }
          />
          {page.facts.length > 0 ? (
            <Rows
              title={en('installerPage.site')}
              rows={page.facts.map((f) => [f.label, f.answer ?? open] as const)}
            />
          ) : null}
          {page.firewall !== null && page.firewall.length > 0 ? (
            <Rows
              title={en('installerPage.network')}
              rows={page.firewall.map(
                (l) =>
                  [
                    `${l.hosts.join(', ')} (${l.ip})`,
                    en('installerPage.ports', { list: l.ports.join(', ') }),
                  ] as const,
              )}
            />
          ) : null}
          {page.readiness.length > 0 ? (
            <Rows
              title={en('installerPage.readiness')}
              rows={page.readiness.map((r) => [r.label, r.answer ?? open] as const)}
            />
          ) : null}
          <p>{en('installerPage.contact')}</p>
        </div>
      </Card>
    </>
  );
}
