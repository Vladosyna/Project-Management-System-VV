// PC AC1 (D-83): the order of an installer's jobs and the part of a job that opens first. Kept apart from the screen so it
// is tested on its own.
import type { PartnerJob } from './api.ts';

export const JOB_PARTS = ['store', 'people', 'cameras', 'files'] as const;
export type JobPart = (typeof JOB_PARTS)[number];

const OVER = ['done', 'cancelled'];
export const jobIsOver = (job: PartnerJob) => OVER.includes(job.status);

/** What is still to do first, by its date (without one last), then what is over, the latest first. */
export function jobsInOrder(jobs: readonly PartnerJob[]): PartnerJob[] {
  const open = jobs.filter((j) => !jobIsOver(j));
  const over = jobs.filter(jobIsOver);
  return [
    ...open.sort((a, b) => (a.scheduledOn ?? '9999').localeCompare(b.scheduledOn ?? '9999')),
    ...over.sort((a, b) => (b.scheduledOn ?? '').localeCompare(a.scheduledOn ?? '')),
  ];
}

/** The page of the store ends with the work (app.partner_store_page). */
export const partsOf = (job: PartnerJob) => JOB_PARTS.filter((p) => p !== 'store' || !jobIsOver(job));

/** Before the visit: who comes; from its day on: the cameras. */
export const firstPart = (job: PartnerJob, today: string): JobPart =>
  jobIsOver(job) || (job.scheduledOn !== null && job.scheduledOn <= today) ? 'cameras' : 'people';
