// PC AC1 (D-83): what a person of an installer company sees after signing in: the jobs of the own company with the store, the
// statement of work and the date. Outside the shell of staff: no menu, no search, no other page.
import type { MessageKey } from '@ocs/i18n';
import { useEffect, useState } from 'react';
import { AuthLayout, Button, Card, DataTable, FormMessage, PublicPage, useI18n } from '@ocs/ui';
import { loadPartnerJobs, type PartnerJob } from '../api.ts';
import { CabinetCrew } from './cabinet-crew.tsx';
import { CabinetFiles } from './cabinet-files.tsx';
import { CabinetPoints } from './cabinet-points.tsx';
import { UserMenu } from '../user-menu.tsx';

/** The account exists, but external access is switched off (core/permissions). */
export function AccessClosedPage() {
  const { t } = useI18n();
  return (
    <AuthLayout title={t('cabinet.title')}>
      <p>{t('cabinet.closed')}</p>
      <UserMenu external />
    </AuthLayout>
  );
}

export function PartnerCabinet({ name }: { name: string }) {
  const { t, language } = useI18n();
  const [openJob, setOpenJob] = useState<PartnerJob | null>(null);
  const [jobs, setJobs] = useState<readonly PartnerJob[] | 'closed' | 'failed' | null>(null);
  useEffect(() => {
    loadPartnerJobs().then(
      (r) => {
        setJobs(r?.jobs ?? 'closed');
      },
      () => {
        setJobs('failed');
      },
    );
  }, []);
  const countries = new Intl.DisplayNames([language], { type: 'region' });
  return (
    <PublicPage>
      <h1>{t('cabinet.title')}</h1>
      <Card title={t('cabinet.jobs')} titleId="cabinet-jobs">
        {jobs === null ? <p>{t('common.loading')}</p> : null}
        {typeof jobs === 'string' ? <FormMessage tone="error">{t(`cabinet.${jobs}`)}</FormMessage> : null}
        {Array.isArray(jobs) && jobs.length === 0 ? <p>{t('cabinet.none')}</p> : null}
        {Array.isArray(jobs) && jobs.length > 0 ? (
          <DataTable
            caption={t('cabinet.jobs')}
            rows={jobs as readonly PartnerJob[]}
            rowId={(j) => j.id}
            columns={[
              {
                key: 'store',
                label: t('cabinet.store'),
                phone: 'title',
                render: (j) => (
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={() => {
                      setOpenJob(j);
                    }}
                  >
                    {`${j.store} · ${j.projectId}`}
                  </Button>
                ),
              },
              {
                key: 'place',
                label: t('cabinet.place'),
                render: (j) => `${j.city}, ${countries.of(j.countryCode) ?? j.countryCode}`,
              },
              { key: 'date', label: t('cabinet.date'), render: (j) => j.scheduledOn ?? t('cabinet.noDate') },
              {
                key: 'work',
                label: t('cabinet.work'),
                render: (j) =>
                  `${t(`installers.scope.${j.scope}`)} · ${t('cabinet.sensors', { n: String(j.sensorCount) })}`,
              },
              { key: 'sow', label: t('cabinet.sow'), render: (j) => j.sowVersion ?? '—' },
              {
                key: 'status',
                label: t('cabinet.status'),
                render: (j) => t(`installers.status.${j.status}` as MessageKey),
              },
            ]}
          />
        ) : null}
      </Card>
      {openJob ? <CabinetCrew key={`crew-${openJob.id}`} job={openJob} /> : null}
      {openJob ? (
        <CabinetPoints
          key={openJob.id}
          job={openJob}
          onClose={() => {
            setOpenJob(null);
          }}
        />
      ) : null}
      {openJob ? <CabinetFiles key={`files-${openJob.id}`} job={openJob} /> : null}
      <p data-testid="signed-in-user">{t('cabinet.signedInAs', { name })}</p>
      <div className="ocs-schedule-fields">
        <UserMenu external />
      </div>
    </PublicPage>
  );
}
