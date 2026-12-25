// /calibration — the stores waiting for their calibration (Vlad, 25 Dec) and what each waits for. The steps themselves are
// recorded on the store's Technical tab. Internal.
import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Card, DataTable, LoadFailed, PageHeader, StatusChip, type Column, useI18n } from '@ocs/ui';
import { loadCalibrationQueue, loadPortfolio, loadStaff, type CalibrationQueueRow } from '../api.ts';
import { countryName, dayLabel } from '../dates.ts';

const TONE = {
  waiting_dpia: 'escalated',
  to_request: 'wait',
  requested: 'progress',
  access_open: 'progress',
  access_ended: 'escalated',
} as const;

export function CalibrationQueuePage() {
  const { t, language } = useI18n();
  const [data, setData] = useState<CalibrationQueueRow[] | 'forbidden' | 'failed' | null>(null);
  const [pms, setPms] = useState<ReadonlyMap<string, string>>(new Map());
  const [version, setVersion] = useState(0);
  useEffect(() => {
    loadCalibrationQueue().then(
      (d) => {
        setData(d ?? 'forbidden');
      },
      () => {
        setData('failed');
      },
    );
  }, [version]);
  useEffect(() => {
    // The names are a help only: without them the list still says what each store waits for.
    Promise.all([loadPortfolio(), loadStaff()]).then(
      ([stores, staff]) => {
        const name = new Map(staff.map((s) => [s.id, s.name]));
        setPms(new Map(stores.sites.map((s) => [s.id, name.get(s.pmId ?? '') ?? ''])));
      },
      () => undefined,
    );
  }, []);
  const day = (on: string | null) => (on ? dayLabel(on, language) : '—');
  const columns: Column<CalibrationQueueRow>[] = [
    {
      key: 'store',
      label: t('portfolio.col.site'),
      phone: 'title',
      sortValue: (r) => r.projectId,
      filter: (r) => r.projectId,
      render: (r) => (
        <>
          <Link to="/sites/$siteId/$tab" params={{ siteId: r.siteId, tab: 'technical' }}>
            {r.projectId}
          </Link>
          <div className="ocs-muted">{r.name}</div>
        </>
      ),
    },
    {
      key: 'installed',
      label: t('calibration.queue.installed'),
      sortValue: (r) => r.installedOn ?? '9999',
      render: (r) => day(r.installedOn),
    },
    {
      key: 'dpia',
      label: t('commercial.kind.dpia'),
      sortValue: (r) => r.dpiaOn ?? '9999',
      render: (r) => day(r.dpiaOn),
    },
    {
      key: 'state',
      label: t('calibration.queue.waitsFor'),
      sortValue: (r) => r.state,
      filter: (r) => t(`calibration.queue.state.${r.state}`),
      render: (r) => <StatusChip tone={TONE[r.state]}>{t(`calibration.queue.state.${r.state}`)}</StatusChip>,
    },
    {
      key: 'requested',
      label: t('calibration.date'),
      sortValue: (r) => r.requestedOn ?? '9999',
      render: (r) => day(r.requestedOn),
    },
    {
      key: 'pm',
      label: t('site.pm'),
      sortValue: (r) => pms.get(r.siteId) ?? '',
      render: (r) => pms.get(r.siteId) ?? '',
    },
  ];
  return (
    <>
      <PageHeader
        eyebrow=""
        title={t('calibration.queue.title')}
        {...(Array.isArray(data) ? { count: data.length } : {})}
      />
      <Card>
        <p>{t('calibration.queue.intro')}</p>
        {data === null ? <p>{t('common.loading')}</p> : null}
        {data === 'forbidden' ? <p>{t('calibration.noAccess')}</p> : null}
        {data === 'failed' ? (
          <LoadFailed
            onRetry={() => {
              setVersion((v) => v + 1);
            }}
          />
        ) : null}
        {Array.isArray(data) && data.length === 0 ? <p>{t('calibration.queue.empty')}</p> : null}
        {Array.isArray(data) && data.length > 0 ? (
          <DataTable
            caption={t('calibration.queue.title')}
            columns={columns}
            rows={data}
            rowId={(r) => r.siteId}
            rowLabel={(r) => r.projectId}
            groupOf={(r) => r.countryCode}
            groupLabel={(cc) => countryName(cc, language)}
          />
        ) : null}
      </Card>
    </>
  );
}
