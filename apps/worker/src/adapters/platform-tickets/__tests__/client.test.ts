// Ticket centre client: sign-in, complete reads, no contact details, retries, errors without secrets. A scripted fetch
// stands in for the platform; no network.
import { describe, expect, it } from 'vitest';
import { createPlatformTickets } from '../index.ts';

const creds = { baseUrl: 'https://gateway.test/app/', appkey: 'test-appkey', centerId: 2 };
const ticket = (id: string, more = {}) => ({
  ticketId: id,
  title: null,
  ticketTitle: `Ticket ${id}`,
  status: 'ASSIGNED',
  storeCode: '',
  createdAt: '2026-11-28T10:00:00.123Z',
  contactName: 'Contact A',
  contactPhone: '000',
  contactEmail: 'contact@client.example',
  ...more,
});
const ok = (data: unknown) => ({ status: 200, body: { code: 200, msg: 'success', data } });
const signIn = [
  ok({ token: 'token-1' }),
  ok([
    { id: 1, baseUrl: 'https://one.test', token: 'centre-1' },
    { id: 2, baseUrl: 'https://two.test', token: 'centre-2' },
  ]),
];
const page = (total: number, ...records: unknown[]) => ok({ records, total });
const expired = { status: 401, body: { code: 401, msg: 'Token expired or invalid' } };

function client(responses: { status: number; body?: unknown }[], now = () => 0) {
  const calls: { url: string; method: string; headers: Record<string, string>; body?: string }[] = [];
  const api = createPlatformTickets(creds, {
    now,
    sleep: () => Promise.resolve(),
    fetch: (url, init) => {
      calls.push({ url, ...init });
      const next = responses.shift();
      if (!next) throw new Error('no more scripted responses');
      return Promise.resolve({ status: next.status, json: () => Promise.resolve(next.body) });
    },
  });
  return { api, calls };
}

describe('ticket centre client', () => {
  it('signs in, reads every page of the chosen centre, and only ever reads tickets', async () => {
    const c = client([...signIn, page(2, ticket('1')), page(2, ticket('2'))]);
    expect((await c.api.allTickets()).map((x) => x.title)).toEqual(['Ticket 1', 'Ticket 2']);
    expect(c.calls.map((x) => `${x.method} ${x.url.replace('https://gateway.test/app', '')}`)).toEqual([
      'POST /open/token',
      'POST /api/ticket-auth/token',
      'GET /api/v1/tickets/ops/list?scope=all&page=1&pageSize=100',
      'GET /api/v1/tickets/ops/list?scope=all&page=2&pageSize=100',
    ]);
    expect(c.calls[2]?.headers).toEqual({
      Token: 'token-1',
      'ticket-authorization': 'Bearer centre-2',
      'Ticket-Server': 'https://two.test',
    });
  });

  it('never passes contact details on; empty text becomes null', async () => {
    const c = client([...signIn, page(1, ticket('1'))]);
    const [first] = await c.api.allTickets();
    expect(JSON.stringify(first)).not.toMatch(/contact/i);
    expect(first).toMatchObject({ storeCode: null, deadline: null, reopenCount: 0 });
  });

  it('keeps the sign-in between reads, renews it before it ends, and once when it is refused', async () => {
    let time = 0;
    const one = page(1, ticket('1'));
    const c = client([...signIn, one, one, ...signIn, one, expired, ...signIn, one], () => time);
    await c.api.allTickets();
    await c.api.allTickets();
    expect(c.calls).toHaveLength(4);
    time = 91 * 60_000;
    await c.api.allTickets();
    expect(c.calls).toHaveLength(7);
    await c.api.allTickets();
    expect(c.calls).toHaveLength(11);
  });

  it('retries a server error; an incomplete read is an error, never a short list', async () => {
    const c = client([...signIn, { status: 502 }, page(1, ticket('1'))]);
    expect(await c.api.allTickets()).toHaveLength(1);
    const short = client([...signIn, page(2, ticket('1')), page(2)]);
    await expect(short.api.allTickets()).rejects.toThrow('list: incomplete');
  });

  it('reports the step and the reason, never a secret', async () => {
    const refused = client([{ status: 200, body: { code: 500, msg: 'test-appkey is wrong', data: null } }]);
    await expect(refused.api.allTickets()).rejects.toThrow(/^token: code 500$/);
    const changed = client([...signIn, page(1, { ticketId: '1' })]);
    await expect(changed.api.allTickets()).rejects.toThrow(/^list: unexpected response shape$/);
    const missing = client([ok({ token: 'token-1' }), ok([])]);
    await expect(missing.api.allTickets()).rejects.toThrow('centres: the ticket centre is not available');
  });
});
