// DHL push: webhook messages from the v1.2.5 spec examples, the shared-header check, subscription requests.
// No network; test key and test token only.
import { describe, expect, it } from 'vitest';
import { createDhlPush, hookTokenMatches, readPush } from '../push.ts';

const SELF = 'https://api-test.dhl.com/tracking/push/v1/subscription/sub-0001';

describe('DHL push webhook', () => {
  it('reads validate / ready / failure / unknown messages', () => {
    expect(readPush({ scope: 'subscription.validate', self: SELF, secret: 'one-time' })).toEqual({
      kind: 'validate',
      subscriptionId: 'sub-0001',
      secret: 'one-time',
    });
    expect(
      readPush({ scope: 'subscription.ready', self: SELF, expires: '2027-02-15T08:42:00Z' }),
    ).toMatchObject({
      kind: 'ready',
    });
    expect(
      readPush({ scope: 'subscription.failure', self: SELF, failure: { title: 'Hook unreachable' } }),
    ).toEqual({
      kind: 'failure',
      subscriptionId: 'sub-0001',
      reason: 'Hook unreachable',
    });
    expect(readPush({ scope: 'subscription.validate', self: SELF })).toEqual({ kind: 'ignored' });
    expect(readPush({ scope: 'subscription.other', self: SELF })).toEqual({ kind: 'ignored' });
    expect(readPush('junk')).toEqual({ kind: 'ignored' });
  });

  it('maps a push message to OCS tracking with a stable idempotency key', () => {
    const body = {
      scope: 'subscription.push',
      format: 'Default',
      self: SELF,
      shipments: [
        {
          id: 'TEST000001',
          status: { timestamp: '2023-01-29T16:02:00', statusCode: 'delivered', status: 'DELIVERED' },
        },
        { status: { timestamp: '2023-01-29T16:02:00', statusCode: 'transit' } },
      ],
    };
    const m = readPush(body);
    expect(m.kind).toBe('push');
    if (m.kind !== 'push') return;
    expect(m.items).toHaveLength(1);
    expect(m.items[0]).toMatchObject({
      awb: 'TEST000001',
      tracking: { status: 'delivered', deliveredOn: '2023-01-29' },
    });
    const again = readPush(body);
    expect(again.kind === 'push' && again.items[0]?.key).toBe(m.items[0]?.key);
  });

  it('checks the hook token in constant time and refuses empty values', () => {
    expect(hookTokenMatches('token-1', 'token-1')).toBe(true);
    expect(hookTokenMatches('token-2', 'token-1')).toBe(false);
    expect(hookTokenMatches('short', 'token-1')).toBe(false);
    expect(hookTokenMatches(undefined, 'token-1')).toBe(false);
    expect(hookTokenMatches('', '')).toBe(false);
  });
});

describe('DHL push subscriptions', () => {
  function scripted(responses: { status: number; body?: unknown }[]) {
    const calls: { url: string; method?: string; headers: Record<string, string>; body?: string }[] = [];
    const fetch = (
      url: string,
      init: { method?: string; headers: Record<string, string>; body?: string },
    ) => {
      calls.push({ url, ...init });
      const next = responses.shift();
      if (!next) throw new Error('no more scripted responses');
      return Promise.resolve({ status: next.status, json: () => Promise.resolve(next.body) });
    };
    return { fetch, calls };
  }

  it('subscribes AWBs with our hook token, activates with the secret, removes', async () => {
    const s = scripted([
      { status: 201, body: { scope: 'subscription.create', self: SELF } },
      { status: 202 },
      { status: 204 },
    ]);
    const dhl = createDhlPush({ apiKey: 'test-key' }, { fetch: s.fetch });
    const id = await dhl.subscribe({
      awbs: ['TEST000001'],
      hookUri: 'https://ocs.example.test/api/hooks/dhl',
      hookHeader: 'X-Ocs-Hook-Token',
      hookToken: 'test-token',
    });
    expect(id).toBe('sub-0001');
    await dhl.activate(id, 'one-time');
    await dhl.remove(id, 'one-time');
    expect(s.calls[0]?.url).toBe('https://api-eu.dhl.com/tracking/push/v1/subscription');
    expect(s.calls[0]?.headers['DHL-API-Key']).toBe('test-key');
    expect(JSON.parse(s.calls[0]?.body ?? '{}')).toMatchObject({
      type: 'Shipment',
      shipmentIDs: ['TEST000001'],
      hook: { authentication: { type: 'ApiKeyAuthentication', header: 'X-Ocs-Hook-Token' } },
    });
    expect(s.calls[1]).toMatchObject({ method: 'POST', headers: { 'DHL-API-Hook-Secret': 'one-time' } });
    expect(s.calls[2]?.method).toBe('DELETE');
  });

  it('refuses more than 10 AWBs and a non-https hook', async () => {
    const dhl = createDhlPush({ apiKey: 'test-key' }, { fetch: scripted([]).fetch });
    const hook = { hookHeader: 'X-Ocs-Hook-Token', hookToken: 't' };
    await expect(
      dhl.subscribe({
        awbs: Array.from({ length: 11 }, (_, i) => `A${String(i)}`),
        hookUri: 'https://x.test',
        ...hook,
      }),
    ).rejects.toThrow('1..10');
    await expect(dhl.subscribe({ awbs: ['A'], hookUri: 'http://x.test', ...hook })).rejects.toThrow('https');
  });
});
