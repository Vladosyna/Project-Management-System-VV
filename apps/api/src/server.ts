// Starts the API. Configuration comes from the environment only (no secrets in code or files).
import { serve } from '@hono/node-server';
import { createRuntime } from '@ocs/core/runtime';
import { createApp } from './app.ts';
import { localObjectStore } from './object-store.ts';
import { s3ObjectStore } from './s3-object-store.ts';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

const runtime = createRuntime({
  databaseUrl: required('OCS_DATABASE_URL'),
  auth: { secret: required('OCS_AUTH_SECRET'), baseURL: required('OCS_PUBLIC_URL') },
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
const options = {
  ...(introspection ? { introspection } : {}),
  ...(fileStore ? { fileStore } : {}),
};
serve({ fetch: createApp(runtime, options).fetch, port });
console.log(JSON.stringify({ level: 'info', msg: 'api listening', port }));
