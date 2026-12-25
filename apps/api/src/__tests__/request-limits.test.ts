import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { apiHeaders, JSON_BYTES, requestLimits } from '../request-limits.ts';
import { errorResponse } from '../errors.ts';

function app() {
  const a = new Hono();
  a.onError((err, c) => errorResponse(err, c));
  a.use('*', apiHeaders());
  a.use('*', requestLimits());
  a.post('*', async (c) => {
    const type = c.req.header('content-type') ?? '';
    if (type.startsWith('multipart')) await c.req.formData();
    else await c.req.json();
    return c.json({ ok: true });
  });
  return a;
}

const post = (path: string, body: string, type = 'application/json', length?: number) =>
  app().request(`http://localhost${path}`, {
    method: 'POST',
    body,
    headers: { 'content-type': type, ...(length ? { 'content-length': String(length) } : {}) },
  });

describe('request limits (security review, 25 Dec)', () => {
  it('refuses a JSON body over the limit with 413, on public and signed-in routes alike', async () => {
    const big = 'a'.repeat(JSON_BYTES + 1);
    expect((await post('/api/invitations/accept', big)).status).toBe(413);
    expect((await post('/api/sites/x/status', big)).status).toBe(413);
  });

  it('lets a file upload be larger than JSON only behind the session gate', async () => {
    const declared = JSON_BYTES + 1;
    const form = 'multipart/form-data; boundary=x';
    expect((await post('/api/invitations/accept', '--x--', form, declared)).status).toBe(413);
    expect((await post('/mcp', '--x--', form, declared)).status).toBe(413);
    expect((await post('/api/sites/x/files', '--x--', form, declared)).status).not.toBe(413);
  });

  it('answers 400, not 500, to a body that is not JSON', async () => {
    const res = await post('/api/invitations/accept', 'not json');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: 'invalid_json',
      message: 'The request body is not valid JSON',
    });
  });

  it('sends the secure headers with every answer', async () => {
    const res = await post('/api/x', '{}');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('strict-transport-security')).toMatch(/max-age=\d+/);
  });
});
