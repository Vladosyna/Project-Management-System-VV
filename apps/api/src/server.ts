// Starts the API. Configuration comes from the environment only (no secrets in code or files).
import { serve } from '@hono/node-server';
import { createRuntime } from '@ocs/core/runtime';
import { createApp } from './app.ts';
import { smtpMailer } from './mailer.ts';
import {
  clamavScanner,
  dingtalkDriveFromEnv,
  localObjectStore,
  createDhlPush,
  createPlatformStorage,
} from '../../worker/src/index.ts';
import { s3ObjectStore } from './s3-object-store.ts';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

// Sub-path deployment (e.g. https://host/ocs): the full public URL, so that sign-in, OAuth discovery and the MCP
// resource keep the path; the app puts back the mount the proxy strips (app.ts).
const publicUrl = required('OCS_PUBLIC_URL');
const runtime = createRuntime({
  databaseUrl: required('OCS_DATABASE_URL'),
  auth: {
    secret: required('OCS_AUTH_SECRET'),
    baseURL: publicUrl,
    // Audit H1: the header the reverse proxy sets to the client address (e.g. X-Real-IP), for per-client limits.
    clientIpHeader: process.env.OCS_CLIENT_IP_HEADER,
  },
});
// D-33: set once an admin has created the MCP resource client (Admin screen); the secret lives in the secret store.
const introspectionId = process.env.OCS_MCP_INTROSPECTION_CLIENT_ID;
const introspectionSecret = process.env.OCS_MCP_INTROSPECTION_CLIENT_SECRET;
const introspection =
  introspectionId && introspectionSecret
    ? { clientId: introspectionId, clientSecret: introspectionSecret }
    : undefined;
if (!introspection) {
  console.warn(
    JSON.stringify({
      level: 'warn',
      msg: 'AI agent tokens checked without introspection: no audience check, agent name not in audit',
    }),
  );
}
const port = Number(process.env.PORT ?? '3000');
// D-46: file storage — an S3-compatible bucket in the deployment's region (OCS_S3_*, D-48), else a directory on the host
// (OCS_FILE_STORE_DIR, development); without either, uploads answer 503. Keys come from the secret store.
const fileDir = process.env.OCS_FILE_STORE_DIR;
const bucket = process.env.OCS_S3_BUCKET;
const fileStore = bucket
  ? s3ObjectStore({
      bucket,
      region: required('OCS_S3_REGION'),
      ...(process.env.OCS_S3_ENDPOINT ? { endpoint: process.env.OCS_S3_ENDPOINT } : {}),
      accessKeyId: required('OCS_S3_ACCESS_KEY_ID'),
      secretAccessKey: required('OCS_S3_SECRET_ACCESS_KEY'),
    })
  : fileDir
    ? localObjectStore(fileDir)
    : undefined;
// 03 §7: ClamAV next to OCS scans the market's files; without OCS_CLAMAV_HOST the market's page takes none.
const clamav = process.env.OCS_CLAMAV_HOST;
const fileScanner = clamav ? clamavScanner(clamav, Number(process.env.OCS_CLAMAV_PORT ?? '3310')) : undefined;
// E14: DHL Push webhook. Token and API key from the secret store; without the token the hook refuses every call.
const dhlApiKey = process.env.OCS_DHL_API_KEY;
const dhlHook = {
  token: process.env.OCS_DHL_HOOK_TOKEN ?? '',
  header: process.env.OCS_DHL_HOOK_HEADER ?? 'X-Ocs-Hook-Token',
  ...(dhlApiKey ? { push: createDhlPush({ apiKey: dhlApiKey }) } : {}),
};
// D-77: the platform's shipped devices, with the appkey of the ticket centre (D-65); without it, no button works.
const platformUrl = process.env.OCS_TICKETS_URL;
const platformKey = process.env.OCS_TICKETS_APPKEY;
const platformStorage =
  platformUrl && platformKey
    ? createPlatformStorage({ baseUrl: platformUrl, appkey: platformKey })
    : undefined;
// D-73: the mail account for registration and access links; without it, the inviter passes the link on.
const mailer = smtpMailer(process.env);
// D-97: the same DingTalk settings as the worker; without them a file whose copy was removed opens only in DingTalk.
const drive = dingtalkDriveFromEnv((name) => process.env[name] ?? '');
const options = {
  ...(drive ? { drive } : {}),
  ...(mailer ? { mailer } : {}),
  clientIpHeader: process.env.OCS_CLIENT_IP_HEADER,
  ...(process.env.OCS_CASE_IMAP_USER ? { caseMailbox: process.env.OCS_CASE_IMAP_USER } : {}),
  ...(introspection ? { introspection } : {}),
  ...(fileStore ? { fileStore } : {}),
  ...(fileScanner ? { fileScanner } : {}),
  ...(platformStorage ? { platformStorage } : {}),
  dhlHook,
  publicUrl,
};
serve({ fetch: createApp(runtime, options).fetch, port });
console.log(JSON.stringify({ level: 'info', msg: 'api listening', port }));
