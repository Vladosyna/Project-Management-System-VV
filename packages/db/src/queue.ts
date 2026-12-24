// Scheduled jobs (P-05: pg-boss on the OCS PostgreSQL, no extra infrastructure). Apps reach it through
// @ocs/core/runtime. Each job runs on a cron schedule; pg-boss runs one job per tick across every worker
// instance, so two replicas never run it twice; a failed run is retried; runs never overlap (singleton queue).
import { PgBoss } from 'pg-boss';

export interface ScheduledJob {
  /** Queue name, e.g. "device-platform". */
  readonly name: string;
  /** How often, in minutes: 1–59, or whole hours that divide a day (60, 120, … 1440 = once a day). */
  readonly everyMinutes: number;
  readonly run: () => Promise<unknown>;
}

export interface JobScheduler {
  stop(): Promise<void>;
}

/** Daily jobs run at 22:00 UTC: the day is over in China, and the result is there before work starts there and in Europe. */
const DAILY = '0 22 * * *';

export function cronEvery(minutes: number): string {
  if (minutes === 1440) return DAILY;
  if (minutes === 60) return '0 * * * *'; // hourly, at minute 0
  if (minutes > 60 && 1440 % minutes === 0 && minutes % 60 === 0) return `0 */${String(minutes / 60)} * * *`;
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 59) {
    throw new Error('a job interval must be 1 to 59 minutes, or whole hours that divide a day (60 to 1440)');
  }
  return minutes === 1 ? '* * * * *' : `*/${String(minutes)} * * * *`;
}

/** `connectionString`: a role allowed to create and own the `pgboss` schema (deploy step). */
export async function startScheduledJobs(
  connectionString: string,
  jobs: readonly ScheduledJob[],
): Promise<JobScheduler> {
  const boss = new PgBoss({ connectionString, schema: 'pgboss' });
  boss.on('error', (error: unknown) => {
    console.error(JSON.stringify({ queue: 'pg-boss', error: error instanceof Error ? error.name : 'Error' }));
  });
  await boss.start();
  for (const job of jobs) {
    await boss.createQueue(job.name, { policy: 'singleton', retryLimit: 2, retryDelay: 60 });
    await boss.schedule(job.name, cronEvery(job.everyMinutes));
    await boss.work(job.name, async () => {
      await job.run();
    });
  }
  return { stop: () => boss.stop({ graceful: true }) };
}
