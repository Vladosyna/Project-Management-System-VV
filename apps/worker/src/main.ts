// Worker entry point: runs the device platform job on a fixed interval. Configuration and secrets come from the
// environment / secret store only (CLAUDE.md §3 rule 6); nothing here is a default credential.
// Scheduling is pg-boss (P-05), one run per tick across all worker instances.
import { createRuntime, startScheduledJobs } from '@ocs/core/runtime';
import { createCaseMailbox } from './adapters/case-mailbox/index.ts';
import { createLetterReader } from './adapters/letter-reader/index.ts';
import { createPlatformTickets } from './adapters/platform-tickets/index.ts';
import { combinePlatforms, createDevicePlatform } from './adapters/device-platform/index.ts';
import { runDevicePlatformJob } from './jobs/device-platform.ts';
import { runMallMatchJob } from './jobs/mall-match.ts';
import { runPlatformTicketsJob } from './jobs/platform-tickets.ts';
import { caseMailJob } from './jobs/case-mail.ts';
import { formFindingHandlers } from './jobs/form-findings.ts';
import { letterProposalsJob } from './jobs/letter-proposals.ts';
import { runCaseAlertsJob } from './jobs/case-alerts.ts';
import { runCommercialAlertsJob } from './jobs/commercial-alerts.ts';
import { runInstallerAlertsJob } from './jobs/installer-alerts.ts';
import { runCrewPassportsJob } from './jobs/crew-passports.ts';
import { runDeviceProposalsJob } from './jobs/device-proposals.ts';
import { runIntakeConditionsJob } from './jobs/intake-conditions.ts';
import { runFormRecheckJob } from './jobs/form-recheck.ts';
import { runFormRemindersJob } from './jobs/form-reminders.ts';
import { runLeaverAlertsJob } from './jobs/leaver-alerts.ts';
import { runReadinessAlertsJob } from './jobs/readiness-alerts.ts';
import { workNoticeHandlers } from './jobs/work-notices.ts';
import { dueDigestJob } from './jobs/due-digest.ts';
import { createDingtalkNotices } from './adapters/dingtalk-notices/index.ts';
import { runAccessAlertsJob } from './jobs/access-alerts.ts';
import { runBatchIssueAlertsJob } from './jobs/batch-issue-alerts.ts';
import { runCalibrationAlertsJob } from './jobs/calibration-alerts.ts';
import { runStockCheckJob } from './jobs/stock-check.ts';
import { createDhlTracking } from './adapters/dhl-tracking/index.ts';
import { dhlTrackingJob } from './jobs/dhl-tracking.ts';
import { createPlatformStorage } from './adapters/platform-storage/index.ts';
import { runDeviceListJob } from './jobs/device-list.ts';
import { runShipmentAlertsJob } from './jobs/shipment-alerts.ts';
import { dingtalkDriveFromEnv } from './adapters/dingtalk-drive/index.ts';
import { clamavScanner } from './adapters/file-scanner/index.ts';
import { letterFileKeeper } from './jobs/letter-files.ts';
import { localObjectStore } from './adapters/object-store/index.ts';
import { runDingtalkUploadJob } from './jobs/dingtalk-upload.ts';
import { runDriveVersionsJob } from './jobs/drive-versions.ts';
import { runFileCopiesJob } from './jobs/file-copies.ts';

const required = ['OCS_DATABASE_URL', 'OCS_AUTH_SECRET', 'OCS_PUBLIC_URL'] as const;
const env = (name: string) => process.env[name] ?? '';
const missing = required.filter((name) => env(name) === '');
if (missing.length > 0) {
  console.error(`worker: missing environment ${missing.join(', ')}`);
  process.exit(2);
}
const minutes = Number(env('OCS_DEVICE_SYNC_MINUTES') || '15');

const runtime = createRuntime({
  databaseUrl: env('OCS_DATABASE_URL'),
  auth: { secret: env('OCS_AUTH_SECRET'), baseURL: env('OCS_PUBLIC_URL') },
});
const has = (...names: string[]) => names.every((n) => env(n) !== '');

// E4: device platform, only when its read-only account is in the secret store.
const deviceJobs = has(
  'OCS_PLATFORM_URL',
  'OCS_PLATFORM_USERNAME',
  'OCS_PLATFORM_PASSWORD',
  'OCS_PLATFORM_APPKEY',
)
  ? (() => {
      // One account, one or more addresses separated by commas (eu and retail.europe).
      const platform = combinePlatforms(
        env('OCS_PLATFORM_URL')
          .split(',')
          .map((u) => u.trim())
          .filter((u) => u !== '')
          .map((baseUrl) =>
            createDevicePlatform({
              baseUrl,
              username: env('OCS_PLATFORM_USERNAME'),
              password: env('OCS_PLATFORM_PASSWORD'),
              appkey: env('OCS_PLATFORM_APPKEY'),
            }),
          ),
      );
      return [
        {
          name: 'device-platform',
          everyMinutes: minutes,
          run: async () => {
            const run = await runDevicePlatformJob(runtime.kernel, platform);
            console.log(JSON.stringify({ job: 'device-platform', ...run }));
          },
        },
        {
          // Vlad, 24 Dec: stores not linked yet are matched to new malls by name, once a day.
          name: 'mall-match',
          everyMinutes: 1440,
          run: async () => {
            const run = await runMallMatchJob(runtime.kernel, platform);
            console.log(JSON.stringify({ job: 'mall-match', ...run }));
          },
        },
      ];
    })()
  : [];

// E6 AC7 (D-65): the platform team's ticket centre, read every 5 minutes, only when its access is in the secret store.
const ticketJobs = has('OCS_TICKETS_URL', 'OCS_TICKETS_APPKEY', 'OCS_TICKETS_CENTER_ID')
  ? (() => {
      const center = createPlatformTickets({
        baseUrl: env('OCS_TICKETS_URL'),
        appkey: env('OCS_TICKETS_APPKEY'),
        centerId: Number(env('OCS_TICKETS_CENTER_ID')),
      });
      return [
        {
          name: 'platform-tickets',
          everyMinutes: 5,
          run: async () => {
            const run = await runPlatformTicketsJob(runtime.kernel, center);
            console.log(JSON.stringify({ job: 'platform-tickets', ...run }));
          },
        },
      ];
    })()
  : [];

// E7 (D-08): the case mailbox, read every 2 minutes, only when its access is in the secret store. Read only.
// D-95: the files of the letters are kept only with a virus scanner and the file directory the API reads; with an S3 bucket
// the worker has no store yet.
const mailboxJobs = has('OCS_CASE_IMAP_HOST', 'OCS_CASE_IMAP_USER', 'OCS_CASE_IMAP_PASSWORD')
  ? (() => {
      const keep =
        has('OCS_FILE_STORE_DIR', 'OCS_CLAMAV_HOST') && env('OCS_S3_BUCKET') === ''
          ? letterFileKeeper(
              localObjectStore(env('OCS_FILE_STORE_DIR')),
              clamavScanner(env('OCS_CLAMAV_HOST'), Number(env('OCS_CLAMAV_PORT') || '3310')),
            )
          : undefined;
      const mailbox = createCaseMailbox({
        withFiles: keep !== undefined,
        host: env('OCS_CASE_IMAP_HOST'),
        port: Number(env('OCS_CASE_IMAP_PORT') || '993'),
        user: env('OCS_CASE_IMAP_USER'),
        password: env('OCS_CASE_IMAP_PASSWORD'),
        ownDomains: (env('OCS_OWN_MAIL_DOMAINS') || 'vionvision.com,vion-tech.com')
          .toLowerCase()
          .split(/[\s,]+/)
          .filter(Boolean),
      });
      const read = caseMailJob(runtime.kernel, mailbox, keep);
      return [
        {
          name: 'case-mail',
          everyMinutes: 2,
          run: async () => {
            const run = await read();
            if (Object.values(run).some((n) => n > 0))
              console.log(JSON.stringify({ job: 'case-mail', ...run }));
          },
        },
      ];
    })()
  : [];

// D-93: the central agent, only when a provider's address, model and key are in the secret store. The log holds how much was
// read and what it cost in tokens, never a text or an answer.
const agentJobs = has('OCS_AI_BASE_URL', 'OCS_AI_MODEL', 'OCS_AI_API_KEY')
  ? (() => {
      const reader = createLetterReader(
        { baseUrl: env('OCS_AI_BASE_URL'), model: env('OCS_AI_MODEL'), apiKey: env('OCS_AI_API_KEY') },
        {
          onUsage: (usage) => {
            console.log(JSON.stringify({ job: 'central-agent', ...usage }));
          },
        },
      );
      const files =
        has('OCS_FILE_STORE_DIR') && env('OCS_S3_BUCKET') === ''
          ? localObjectStore(env('OCS_FILE_STORE_DIR'))
          : undefined;
      const letters = letterProposalsJob(runtime.kernel, reader, files);
      const forms = formFindingHandlers(runtime.kernel, reader);
      return [
        {
          name: 'agent-letters',
          everyMinutes: 5,
          run: async () => {
            const run = await letters(new Date());
            if (Object.values(run).some((n) => n > 0))
              console.log(JSON.stringify({ job: 'agent-letters', ...run }));
          },
        },
        {
          // Two at a time: the outbox keeps its transaction open while the model answers.
          name: 'agent-forms',
          everyMinutes: 5,
          run: async () => {
            const run = await runtime.dispatchOutbox('ai-central', forms, { batch: 2 });
            if (Object.values(run).some((n) => n > 0))
              console.log(JSON.stringify({ job: 'agent-forms', ...run }));
          },
        },
      ];
    })()
  : [];

// D-86: the devices the platform shipped, into the factory list once a day; the same access as the ticket centre.
const deviceListJobs = has('OCS_TICKETS_URL', 'OCS_TICKETS_APPKEY')
  ? (() => {
      const storage = createPlatformStorage({
        baseUrl: env('OCS_TICKETS_URL'),
        appkey: env('OCS_TICKETS_APPKEY'),
      });
      return [
        {
          name: 'device-list',
          everyMinutes: 1440,
          run: async () => {
            const run = await runDeviceListJob(runtime.kernel, storage);
            console.log(JSON.stringify({ job: 'device-list', ...run }));
            // Nothing could be read: let the queue try again.
            if (run.days === 0) throw new Error('device-list: the platform did not answer');
          },
        },
      ];
    })()
  : [];

// E14 AC2: DHL status and ETA, every 2 hours, only when the API key is in the secret store.
const dhlJobs = has('OCS_DHL_API_KEY')
  ? (() => {
      const track = dhlTrackingJob(runtime.kernel, createDhlTracking({ apiKey: env('OCS_DHL_API_KEY') }));
      return [
        {
          name: 'dhl-tracking',
          everyMinutes: 120,
          run: async () => {
            console.log(JSON.stringify({ job: 'dhl-tracking', ...(await track()) }));
          },
        },
      ];
    })()
  : [];

// E9: DingTalk work notices, only when the organisation app's credentials are in the secret store (Q5). Without them
// the worker runs as before and events stay pending in the outbox until a notices worker takes them.
const dingtalk = ['OCS_DT_APP_KEY', 'OCS_DT_APP_SECRET', 'OCS_DT_AGENT_ID'].every((n) => env(n) !== '')
  ? createDingtalkNotices({
      appKey: env('OCS_DT_APP_KEY'),
      appSecret: env('OCS_DT_APP_SECRET'),
      agentId: env('OCS_DT_AGENT_ID'),
      ocsOrigin: env('OCS_PUBLIC_URL'),
    })
  : null;
const noticeJobs = dingtalk
  ? [
      {
        // E9 AC1: every minute, so a new action or alert reaches its owner in DingTalk within a minute or two.
        name: 'work-notices',
        everyMinutes: 1,
        run: async () => {
          const handlers = workNoticeHandlers(runtime.kernel, dingtalk, env('OCS_PUBLIC_URL'));
          const run = await runtime.dispatchOutbox('notices', handlers);
          console.log(JSON.stringify({ job: 'work-notices', ...run }));
        },
      },
      {
        // E9 AC1 (ETA due): hourly; acts once a day in OCS_DT_DIGEST_UTC_HOUR (default 0 = 08:00 Beijing).
        name: 'due-digest',
        everyMinutes: 60,
        run: (() => {
          const digest = dueDigestJob(
            runtime.kernel,
            dingtalk,
            env('OCS_PUBLIC_URL'),
            Number(env('OCS_DT_DIGEST_UTC_HOUR') || '0'),
          );
          return async () => {
            const run = await digest();
            if (run.day) console.log(JSON.stringify({ job: 'due-digest', ...run }));
          };
        })(),
      },
    ]
  : [];

// D-46 (2): DingTalk Drive upload of files a person put in their folder. Needs the app credentials, the team space,
// the operator's unionId and read access to the EU file store (OCS_FILE_STORE_DIR, shared with the API). Without any
// of them the job is off and uploads stay pending in OCS.
const drive = dingtalkDriveFromEnv(env);
const copyDays = Number(env('OCS_FILE_COPY_DAYS') || '0');
if (!Number.isInteger(copyDays) || copyDays < 0)
  throw new Error('OCS_FILE_COPY_DAYS must be a number of days');
const uploadJobs =
  drive && env('OCS_FILE_STORE_DIR')
    ? (() => {
        const store = localObjectStore(env('OCS_FILE_STORE_DIR'));
        const upload = {
          name: 'dingtalk-upload',
          everyMinutes: 2,
          run: async () => {
            const run = await runDingtalkUploadJob(runtime.kernel, drive, (key) => store.get(key));
            console.log(JSON.stringify({ job: 'dingtalk-upload', ...run }));
          },
        };
        // D-97: a file someone changed in DingTalk becomes the next version in OCS.
        const versions = {
          name: 'drive-versions',
          everyMinutes: 1440,
          run: async () => {
            const run = await runDriveVersionsJob(runtime.kernel, drive, store);
            console.log(JSON.stringify({ job: 'drive-versions', ...run }));
          },
        };
        // D-97: off until the deployment says after how many days without use a copy may go.
        const tidy = {
          name: 'file-copies',
          everyMinutes: 60,
          run: async () => {
            const run = await runFileCopiesJob(runtime.kernel, drive, store, copyDays);
            console.log(JSON.stringify({ job: 'file-copies', ...run }));
          },
        };
        return copyDays > 0 ? [upload, versions, tidy] : [upload, versions];
      })()
    : [];

// A role that may create and own the pgboss schema; defaults to the main URL.
const queue = await startScheduledJobs(env('OCS_QUEUE_DATABASE_URL') || env('OCS_DATABASE_URL'), [
  ...deviceJobs,
  ...ticketJobs,
  ...mailboxJobs,
  ...agentJobs,
  ...dhlJobs,
  ...deviceListJobs,
  {
    // E2 AC3: hourly is enough for day deadlines; a run finds nothing new until the next expiry.
    name: 'intake-conditions',
    everyMinutes: 60,
    run: async () => {
      const run = await runIntakeConditionsJob(runtime.kernel);
      console.log(JSON.stringify({ job: 'intake-conditions', ...run }));
    },
  },
  {
    // D-101: passport numbers go a week after the visit.
    name: 'crew-passports',
    everyMinutes: 1440,
    run: async () => {
      const run = await runCrewPassportsJob(runtime.kernel);
      console.log(JSON.stringify({ job: 'crew-passports', ...run }));
    },
  },
  {
    // Cameras on the platform or arrived, and not in the store's device list: proposed for it.
    name: 'device-proposals',
    everyMinutes: 60,
    run: async () => {
      const run = await runDeviceProposalsJob(runtime.kernel);
      console.log(JSON.stringify({ job: 'device-proposals', ...run }));
    },
  },
  {
    // R14, R24, R26 (D-34 N2): hourly, like the other alert rules (E8 AC1).
    name: 'commercial-alerts',
    everyMinutes: 60,
    run: async () => {
      const run = await runCommercialAlertsJob(runtime.kernel);
      console.log(JSON.stringify({ job: 'commercial-alerts', ...run }));
    },
  },
  {
    // R9 (SOP-DEL-04 steps 6–7): hourly, like the other alert rules (E8 AC1).
    name: 'readiness-alerts',
    everyMinutes: 60,
    run: async () => {
      const run = await runReadinessAlertsJob(runtime.kernel);
      console.log(JSON.stringify({ job: 'readiness-alerts', ...run }));
    },
  },
  {
    // R33 (D-34 C8): hourly, like the other alert rules (E8 AC1).
    name: 'leaver-alerts',
    everyMinutes: 60,
    run: async () => {
      const run = await runLeaverAlertsJob(runtime.kernel);
      console.log(JSON.stringify({ job: 'leaver-alerts', ...run }));
    },
  },
  {
    // R34, R35, R38, R39 (D-37): what the market still owes on a store's form.
    name: 'form-reminders',
    everyMinutes: 60,
    run: async () => {
      const run = await runFormRemindersJob(runtime.kernel);
      console.log(JSON.stringify({ job: 'form-reminders', ...run }));
    },
  },
  {
    // R43 (D-37 decision 5): a store's form changed after it was accepted.
    name: 'form-recheck',
    everyMinutes: 60,
    run: async () => {
      const run = await runFormRecheckJob(runtime.kernel);
      console.log(JSON.stringify({ job: 'form-recheck', ...run }));
    },
  },
  {
    // R29 (D-44) and R12 (installer job vs store design): hourly, like the other alert rules (E8 AC1).
    name: 'installer-alerts',
    everyMinutes: 60,
    run: async () => {
      const run = await runInstallerAlertsJob(runtime.kernel);
      console.log(JSON.stringify({ job: 'installer-alerts', ...run }));
    },
  },
  {
    // R17–R20 (case-rules.md): hourly, like the other alert rules (E8 AC1).
    name: 'case-alerts',
    everyMinutes: 60,
    run: async () => {
      const run = await runCaseAlertsJob(runtime.kernel);
      console.log(JSON.stringify({ job: 'case-alerts', ...run }));
    },
  },
  {
    // R2 and R28 (D-34 N3, E14 AC3): hourly, like the other alert rules (E8 AC1).
    name: 'shipment-alerts',
    everyMinutes: 60,
    run: async () => {
      const run = await runShipmentAlertsJob(runtime.kernel);
      console.log(JSON.stringify({ job: 'shipment-alerts', ...run }));
    },
  },
  {
    // R44 (D-59): devices short 10 working days before installation; hourly, like the other alert rules (E8 AC1).
    name: 'stock-check',
    everyMinutes: 60,
    run: async () => {
      const run = await runStockCheckJob(runtime.kernel);
      console.log(JSON.stringify({ job: 'stock-check', ...run }));
    },
  },
  {
    // R45 (I6): roles in clients' systems that end, or whose holder left; hourly, like the other alert rules.
    name: 'access-alerts',
    everyMinutes: 60,
    run: async () => {
      const run = await runAccessAlertsJob(runtime.kernel);
      console.log(JSON.stringify({ job: 'access-alerts', ...run }));
    },
  },
  {
    // R47 (I9): devices from a batch with a known problem; hourly, like the other alert rules.
    name: 'batch-issue-alerts',
    everyMinutes: 60,
    run: async () => {
      const run = await runBatchIssueAlertsJob(runtime.kernel);
      console.log(JSON.stringify({ job: 'batch-issue-alerts', ...run }));
    },
  },
  {
    // R3, R10, R11 (D-34 C2): calibration missing, without a DPIA, or its access about to end.
    name: 'calibration-alerts',
    everyMinutes: 60,
    run: async () => {
      const run = await runCalibrationAlertsJob(runtime.kernel);
      console.log(JSON.stringify({ job: 'calibration-alerts', ...run }));
    },
  },
  ...noticeJobs,
  ...uploadJobs,
]);
const stop = () => {
  void queue
    .stop()
    .then(() => runtime.close())
    .then(() => process.exit(0));
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
