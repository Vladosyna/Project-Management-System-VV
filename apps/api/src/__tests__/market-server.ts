// Test only: the API with the market link switched on, for the browser test of the market's page (tools/e2e). The real
// server (server.ts) has no such switch: the link stays closed until its security review (03-engineering-rules §7). The
// one-time codes go to a file instead of e-mail; the addresses are anonymised.
import { appendFile } from 'node:fs/promises';
import { serve } from '@hono/node-server';
import { createRuntime } from '@ocs/core/runtime';
import { createApp } from '../app.ts';
import { localObjectStore } from '../../../worker/src/index.ts';

const env = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
};
const runtime = createRuntime({
  databaseUrl: env('OCS_DATABASE_URL'),
  auth: { secret: env('OCS_AUTH_SECRET'), baseURL: env('OCS_PUBLIC_URL') },
  marketAccess: true,
  externalAccess: true,
});
const app = createApp(runtime, {
  fileStore: localObjectStore(env('OCS_FILE_STORE_DIR')),
  fileScanner: { isClean: (data) => Promise.resolve(!Buffer.from(data).includes('VIRUS')) },
  mailer: {
    sendLink: () => Promise.resolve(false),
    sendCode: async (_to, code) => {
      await appendFile(env('OCS_E2E_CODES_FILE'), `${code}\n`);
      return true;
    },
  },
});
serve({ fetch: app.fetch, port: Number(env('PORT')) });
