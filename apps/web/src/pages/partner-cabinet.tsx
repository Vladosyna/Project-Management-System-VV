// PC AC1 (D-83): what a person of an installer company sees after signing in: the jobs of the own company with the store, the
// statement of work and the date. Outside the shell of staff: no menu, no search, no other page.
import type { MessageKey } from '@ocs/i18n';
import { useEffect, useState } from 'react';
import { AuthLayout, Button, DataTable, FormMessage, PageHeader, PublicPage, StatusChip } from '@ocs/ui';
import { useI18n } from '@ocs/ui';
import { loadPartnerJobs, type PartnerJob } from '../api.ts';
import { firstPart, jobsInOrder, partsOf } from '../cabinet.ts';
import { countryName, dayLabel } from '../dates.ts';
import { useAddress } from '../use-address.ts';
import { CabinetCrew } from './cabinet-crew.tsx';
import { CabinetFiles } from './cabinet-files.tsx';
import { CabinetPoints } from './cabinet-points.tsx';
import { CabinetStore } from './cabinet-store.tsx';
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

const TONE: Record<string, 'ok' | 'wait' | 'risk'> = { done: 'ok', attended_not_ready: 'risk' };

function Status({ job }: { job: PartnerJob }) {
  const { t } = useI18n();
  return (
    <StatusChip tone={TONE[job.status] ?? 'wait'}>
      {t(`installers.status.${job.status}` as MessageKey)}
    </StatusChip>
  );
}

const workOf = (job: PartnerJob, t: ReturnType<typeof useI18n>['t']) =>
  `${t(`installers.scope.${job.scope}`)} · ${t('cabinet.sensors', { n: String(job.sensorCount) })}`;

function JobList(props: { jobs: readonly PartnerJob[]; onOpen: (id: string) => void }) {
  const { t, language } = useI18n();
  return (
    <DataTable
      caption={t('cabinet.jobs')}
      rows={jobsInOrder(props.jobs)}
      rowId={(j) => j.id}
      onOpen={(j) => {
        props.onOpen(j.id);
      }}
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
                props.onOpen(j.id);
              }}
            >
              {j.store}
            </Button>
          ),
        },
        {
          key: 'place',
          label: t('cabinet.place'),
          render: (j) => `${j.city}, ${countryName(j.countryCode, language)}`,
        },
        {
          key: 'date',
          label: t('cabinet.date'),
          render: (j) => (j.scheduledOn ? dayLabel(j.scheduledOn, language) : t('cabinet.noDate')),
        },
        { key: 'work', label: t('cabinet.work'), render: (j) => workOf(j, t) },
        { key: 'status', label: t('cabinet.status'), render: (j) => <Status job={j} /> },
      ]}
    />
  );
}

/** One job on its own page: what, where and when, then one part at a time. */
function JobPage({ job }: { job: PartnerJob }) {
  const { t, language } = useI18n();
  const address = useAddress();
  const parts = partsOf(job);
  const asked = parts.find((p) => p === address.get('part'));
  const part = asked ?? firstPart(job, new Date().toISOString().slice(0, 10));
  return (
    <>
      <p>
        <Status job={job} /> {job.scheduledOn ? dayLabel(job.scheduledOn, language) : t('cabinet.noDate')} ·{' '}
        {workOf(job, t)}
        {job.sowVersion ? ` · ${t('cabinet.sow')} ${job.sowVersion}` : ''}
      </p>
      <div className="ocs-tabs" role="tablist" aria-label={job.store}>
        {parts.map((p) => (
          <a
            key={p}
            id={`job-tab-${p}`}
            href={`?job=${job.id}&part=${p}`}
            role="tab"
            aria-selected={p === part}
            aria-current={p === part ? 'page' : undefined}
            aria-controls={`job-part-${p}`}
            onClick={(e) => {
              e.preventDefault();
              address.set({ part: p });
            }}
          >
            {t(`cabinet.part.${p}`)}
          </a>
        ))}
      </div>
      {/* Every part stays in the page: names typed and not sent yet are still there after a look at the cameras. */}
      {parts.map((p) => (
        <div
          key={p}
          id={`job-part-${p}`}
          role="tabpanel"
          aria-labelledby={`job-tab-${p}`}
          hidden={p !== part}
        >
          {p === 'store' ? <CabinetStore job={job} /> : null}
          {p === 'people' ? <CabinetCrew job={job} /> : null}
          {p === 'cameras' ? <CabinetPoints job={job} /> : null}
          {p === 'files' ? <CabinetFiles job={job} /> : null}
        </div>
      ))}
    </>
  );
}

export function PartnerCabinet({ name }: { name: string }) {
  const { t } = useI18n();
  const address = useAddress();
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
  const job = Array.isArray(jobs)
    ? (jobs as readonly PartnerJob[]).find((j) => j.id === address.get('job'))
    : undefined;
  return (
    <PublicPage>
      <PageHeader
        eyebrow={job ? job.projectId : name}
        title={job ? `${job.store} · ${job.city}` : t('cabinet.title')}
        actions={
          job ? (
            <Button
              onClick={() => {
                address.open({ job: '', part: '' });
              }}
            >
              {t('cabinet.all')}
            </Button>
          ) : null
        }
      />
      {jobs === null ? <p>{t('common.loading')}</p> : null}
      {typeof jobs === 'string' ? <FormMessage tone="error">{t(`cabinet.${jobs}`)}</FormMessage> : null}
      {Array.isArray(jobs) && jobs.length === 0 ? <p>{t('cabinet.none')}</p> : null}
      {job ? <JobPage key={job.id} job={job} /> : null}
      {!job && Array.isArray(jobs) && jobs.length > 0 ? (
        <JobList
          jobs={jobs as readonly PartnerJob[]}
          onOpen={(id) => {
            address.open({ job: id, part: '' });
          }}
        />
      ) : null}
      <p data-testid="signed-in-user">{t('cabinet.signedInAs', { name })}</p>
      <div className="ocs-schedule-fields">
        <UserMenu external />
      </div>
    </PublicPage>
  );
}
