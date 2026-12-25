// Security review (25 Dec): an AI agent never gets a person's access before that person has set up MFA. The web app
// refused such a person (403 mfa_required), but OAuth consent and the agent's token did not ask, so a password alone
// opened MCP and REST. Over HTTP against PostgreSQL.
import { createHash, randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { URI, type TOTP } from 'otpauth';
import { bootstrapAdmin } from '@ocs/core/identity';
import { systemActor } from '@ocs/core/kernel';
import { createRuntime, migrateDatabase, type Runtime } from '@ocs/core/runtime';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import { createApp } from '../app.ts';

const O = 'http://localhost:3000';
const CALLBACK = 'http://127.0.0.1:9/cb';
const PASSWORD = randomBytes(24).toString('hex');
let testDb: TestDatabase;
let rt: Runtime;
let app: ReturnType<typeof createApp>;

/** One browser: its own cookies. */
function browser() {
  const jar = new Map<string, string>();
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const h = new Headers({ origin: O, ...headers });
    if (jar.size && !h.has('authorization'))
      h.set('cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
    if (body !== undefined && !h.has('content-type')) h.set('content-type', 'application/json');
    const res = await app.request(`${O}${path}`, {
      method,
      headers: h,
      redirect: 'manual',
      ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair = ''] = c.split(';');
      const i = pair.indexOf('=');
      jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    const text = await res.text();
    let json: Record<string, unknown> | null;
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = null;
    }
    return { status: res.status, json, location: res.headers.get('location') };
  };
}
type Browser = ReturnType<typeof browser>;

async function enableMfa(b: Browser) {
  const enabled = await b('POST', '/api/auth/two-factor/enable', { password: PASSWORD });
  const totp = URI.parse(String(enabled.json?.totpURI)) as TOTP;
  await b('POST', '/api/auth/two-factor/verify-totp', { code: totp.generate() });
}

/** Register, authorize, consent, exchange: the consent's status and the access token, if any. */
async function connectAgent(b: Browser): Promise<{ consent: number; token: string | null }> {
  const reg = await b('POST', '/api/auth/oauth2/register', {
    client_name: 'Claude',
    redirect_uris: [CALLBACK],
    token_endpoint_auth_method: 'none',
  });
  const clientId = String(reg.json?.client_id);
  const verifier = randomBytes(32).toString('base64url');
  const resource = `${O}/mcp`;
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: CALLBACK,
    scope: 'openid',
    state: 's',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    resource,
  });
  const authorize = await b('GET', `/api/auth/oauth2/authorize?${q.toString()}`);
  const consent = await b('POST', '/api/auth/oauth2/consent', {
    accept: true,
    oauth_query: new URL(authorize.location ?? '', O).search.slice(1),
  });
  const url = typeof consent.json?.url === 'string' ? consent.json.url : null;
  const code = url ? new URL(url, O).searchParams.get('code') : null;
  if (!code) return { consent: consent.status, token: null };
  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: CALLBACK,
    client_id: clientId,
    code_verifier: verifier,
    resource,
  });
  const token = await b('POST', '/api/auth/oauth2/token', form.toString(), {
    'content-type': 'application/x-www-form-urlencoded',
  });
  return { consent: consent.status, token: String(token.json?.access_token) };
}

const toolsList = (b: Browser, token: string) =>
  b(
    'POST',
    '/mcp',
    { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    { authorization: `Bearer ${token}`, accept: 'application/json, text/event-stream' },
  );

let admin: Browser;

/** A staff member who accepted the invitation and set a password, but has not set up MFA yet. */
async function invitedPerson(email: string): Promise<Browser> {
  const invited = await admin('POST', '/api/users/invitations', { email, roles: ['pm'] });
  const token = String(invited.json?.link).split('#')[1];
  const b = browser();
  await b('POST', '/api/invitations/accept', { token, name: 'Person', password: PASSWORD });
  return b;
}

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  await migrateDatabase(testDb.url);
  rt = createRuntime({
    databaseUrl: testDb.url,
    auth: { secret: randomBytes(32).toString('hex'), baseURL: O },
  });
  app = createApp(rt);
  const inv = await rt.kernel.execute(
    bootstrapAdmin,
    systemActor('install'),
    { email: 'person01@example.test' },
    'system',
  );
  admin = browser();
  await admin('POST', '/api/invitations/accept', { token: inv.token, name: 'Person 01', password: PASSWORD });
  await enableMfa(admin);
});

afterAll(async () => {
  await rt.close();
  await testDb.drop();
});

describe('AI agents and MFA (security review, 25 Dec)', () => {
  it('a person without MFA cannot consent to an agent: the web app and OAuth both answer mfa_required', async () => {
    const b = await invitedPerson('person02@example.test');
    expect((await b('GET', '/api/me')).status).toBe(403);
    expect(await connectAgent(b)).toEqual({ consent: 403, token: null });
  });

  it('an agent token stops working when its person has no MFA, and works once they set it up', async () => {
    const b = await invitedPerson('person03@example.test');
    await enableMfa(b);
    const { token } = await connectAgent(b);
    expect(token).toBeTruthy();
    expect((await toolsList(b, String(token))).status).toBe(200);
    await b('POST', '/api/auth/two-factor/disable', { password: PASSWORD });
    expect((await toolsList(b, String(token))).status).toBe(401);
    const rest = await b('POST', '/api/v1/org.site.list', {}, { authorization: `Bearer ${String(token)}` });
    expect(rest.status).toBe(401);
  });
});
