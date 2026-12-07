// D-61 tier C: personal agent tokens over HTTP against PostgreSQL — created once by the person, act as them on
// MCP and REST, named in the audit, refused once revoked; never offered to agents as tools.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { URI, type TOTP } from 'otpauth';
import { bootstrapAdmin } from '@ocs/core/identity';
import { systemActor } from '@ocs/core/kernel';
import { createRuntime, migrateDatabase, type Runtime } from '@ocs/core/runtime';
import { countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { createApp } from '../app.ts';

const O = 'http://localhost:3000';
let testDb: TestDatabase;
let rt: Runtime;
let app: ReturnType<typeof createApp>;
const jar = new Map<string, string>();

const request = async (
  target: ReturnType<typeof createApp>,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
) => {
  const h = new Headers({ origin: O, ...headers });
  if (jar.size && !h.has('authorization')) h.set('cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
  if (body !== undefined && !h.has('content-type')) h.set('content-type', 'application/json');
  const res = await target.request(`${O}${path}`, {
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

const mcp = (
  target: ReturnType<typeof createApp>,
  token: string,
  method: string,
  params: Record<string, unknown> = {},
) =>
  request(
    target,
    'POST',
    '/mcp',
    { jsonrpc: '2.0', id: 1, method, params },
    { authorization: `Bearer ${token}`, accept: 'application/json, text/event-stream' },
  );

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
  await request(app, 'POST', '/api/invitations/accept', {
    token: inv.token,
    name: 'Person 01',
    password: 'correct horse battery staple',
  });
  const enabled = await request(app, 'POST', '/api/auth/two-factor/enable', {
    password: 'correct horse battery staple',
  });
  const totp = URI.parse(String(enabled.json?.totpURI)) as TOTP;
  await request(app, 'POST', '/api/auth/two-factor/verify-totp', { code: totp.generate() });
});

afterAll(async () => {
  await rt.close();
  await testDb.drop();
});

describe('personal agent tokens (D-61 tier C)', () => {
  let token = '';
  let id = '';

  it('the person creates a token; it is shown once, then only its name and hint are listed', async () => {
    const r = await request(app, 'POST', '/api/agent-tokens', { name: 'Agent T', days: 30 });
    expect(r.status).toBe(201);
    token = String(r.json?.token);
    id = String(r.json?.id);
    expect(token).toMatch(/^ocs_pat_[\w-]{43}$/);
    expect(r.json?.hint).toBe(token.slice(-4));
    const list = await request(app, 'GET', '/api/agent-tokens');
    expect(JSON.stringify(list.json)).not.toContain(token);
    expect(list.json).toEqual([
      expect.objectContaining({ id, name: 'Agent T', active: true, lastUsedAt: null }),
    ]);
  });

  it('more than 90 days is refused', async () => {
    expect((await request(app, 'POST', '/api/agent-tokens', { name: 'Too long', days: 91 })).status).toBe(
      400,
    );
  });

  it('the token acts as the person over MCP and REST; the audit names it', async () => {
    expect((await mcp(app, token, 'tools/list')).status).toBe(200);
    const tools = await mcp(app, token, 'tools/list');
    expect(JSON.stringify(tools.json)).not.toContain('identity_agentToken');
    const call = await mcp(app, token, 'tools/call', {
      name: 'identity_user_invite',
      arguments: { email: 'person08@example.test', roles: ['pm'] },
    });
    expect(call.status).toBe(200);
    expect(
      await countRows(testDb.url, `audit_event WHERE command = 'identity.user.invite' AND actor_via = $1`, [
        'mcp:token:Agent T',
      ]),
    ).toBe(1);
    const rest = await request(
      app,
      'POST',
      '/api/v1/org.site.list',
      {},
      { authorization: `Bearer ${token}` },
    );
    expect(rest.status).toBe(200);
    const list = await request(app, 'GET', '/api/agent-tokens');
    expect((list.json as unknown as { lastUsedAt: string | null }[])[0]?.lastUsedAt).not.toBeNull();
  });

  it('an unknown token is refused', async () => {
    expect((await mcp(app, `ocs_pat_${'x'.repeat(43)}`, 'tools/list')).status).toBe(401);
  });

  it('revoked: refused at the next call; the row stays', async () => {
    expect((await request(app, 'POST', `/api/agent-tokens/${id}/revoke`)).status).toBe(200);
    expect((await mcp(app, token, 'tools/list')).status).toBe(401);
    expect((await request(app, 'POST', `/api/agent-tokens/${id}/revoke`)).status).toBe(409);
    expect(
      await countRows(testDb.url, `auth.agent_token WHERE id = $1 AND revoked_at IS NOT NULL`, [id]),
    ).toBe(1);
    expect(
      await countRows(
        testDb.url,
        `audit_event WHERE command = 'identity.agentToken.revoke' AND object_id = $1`,
        [id],
      ),
    ).toBe(1);
  });
});
