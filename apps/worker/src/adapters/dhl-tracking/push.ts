// DHL Push (UTAPI Push Webhook API v1.2.5, E14). DHL calls our webhook; we never poll in normal running.
// Flow: subscribe (≤10 AWBs per request, our hook URI + our own header token) → DHL posts `subscription.validate`
// with a one-time secret → we activate with that secret → `subscription.ready` → `subscription.push` messages.
// The hook token and the DHL API key come from the secret store; neither is logged, nor are message bodies.
// Push messages carry the same shipment shape as the pull API, so mapping is shared (toTracking).
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { type Fetch, Shipment, toTracking, type Tracking, TrackingError } from './client.ts';

export const MAX_AWBS_PER_SUBSCRIPTION = 10;
/** DHL statusCode values we subscribe to: every change that moves an OCS shipment. */
export const PUSH_EVENTS = ['pre-transit', 'transit', 'delivered', 'failure'] as const;

const Message = z.object({
  scope: z.string(),
  self: z.string().optional(),
  secret: z.string().optional(),
  expires: z.string().optional(),
  failure: z.object({ title: z.string().optional(), detail: z.string().optional() }).optional(),
  shipments: z.array(Shipment).optional(),
});

export interface PushItem {
  readonly awb: string;
  readonly tracking: Tracking;
  /** Idempotency key (ocs-integration §2). */ readonly key: string;
}
export type PushMessage =
  | { kind: 'validate'; subscriptionId: string; secret: string }
  | { kind: 'ready'; subscriptionId: string; expires: string | null }
  | { kind: 'removed'; subscriptionId: string }
  | { kind: 'failure'; subscriptionId: string; reason: string }
  | { kind: 'push'; subscriptionId: string; items: PushItem[] }
  | { kind: 'ignored' };

const idOf = (self: string | undefined) => (self ? (self.split('/').pop() ?? '') : '');

/** Parse one webhook body. Unknown scopes and malformed bodies are 'ignored' (answer 2xx; never make DHL retry junk). */
export function readPush(body: unknown): PushMessage {
  const m = Message.safeParse(body);
  if (!m.success) return { kind: 'ignored' };
  const subscriptionId = idOf(m.data.self);
  if (!subscriptionId) return { kind: 'ignored' };
  switch (m.data.scope) {
    case 'subscription.validate':
      return m.data.secret
        ? { kind: 'validate', subscriptionId, secret: m.data.secret }
        : { kind: 'ignored' };
    case 'subscription.ready':
      return { kind: 'ready', subscriptionId, expires: m.data.expires ?? null };
    case 'subscription.remove':
      return { kind: 'removed', subscriptionId };
    case 'subscription.failure':
      return {
        kind: 'failure',
        subscriptionId,
        reason: m.data.failure?.title ?? m.data.failure?.detail ?? 'failure',
      };
    case 'subscription.push': {
      const items = (m.data.shipments ?? []).flatMap((s) => {
        if (!s.id) return [];
        const tracking = toTracking(s);
        return [{ awb: s.id, tracking, key: `dhl:${s.id}:${tracking.at ?? ''}:${tracking.status}` }];
      });
      return { kind: 'push', subscriptionId, items };
    }
    default:
      return { kind: 'ignored' };
  }
}

/** Constant-time check of the header token DHL sends back to us (the one we gave at subscribe time). */
export function hookTokenMatches(received: string | undefined, expected: string): boolean {
  if (!received || !expected) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface DhlPush {
  subscribe(input: {
    awbs: readonly string[];
    hookUri: string;
    hookHeader: string;
    hookToken: string;
  }): Promise<string>;
  activate(subscriptionId: string, secret: string): Promise<void>;
  remove(subscriptionId: string, secret: string): Promise<void>;
}

export function createDhlPush(
  config: { apiKey: string; baseUrl?: string },
  options: { fetch?: Fetch } = {},
): DhlPush {
  const doFetch: Fetch = options.fetch ?? globalThis.fetch;
  const base = (config.baseUrl ?? 'https://api-eu.dhl.com/tracking/push/v1').replace(/\/$/, '');
  const headers = (extra: Record<string, string> = {}) => ({
    'DHL-API-Key': config.apiKey,
    accept: 'application/json',
    ...extra,
  });
  const expect = (status: number, ok: number) => {
    if (status !== ok) throw new TrackingError(`HTTP ${String(status)}`);
  };
  return {
    async subscribe({ awbs, hookUri, hookHeader, hookToken }) {
      if (awbs.length < 1 || awbs.length > MAX_AWBS_PER_SUBSCRIPTION)
        throw new TrackingError('1..10 AWBs per subscription');
      if (!hookUri.startsWith('https://')) throw new TrackingError('hook must be https');
      const res = await doFetch(`${base}/subscription`, {
        method: 'POST',
        headers: headers({ 'content-type': 'application/json' }),
        body: JSON.stringify({
          type: 'Shipment',
          format: 'Default',
          shipmentIDs: awbs,
          events: PUSH_EVENTS,
          hook: {
            uri: hookUri,
            authentication: { type: 'ApiKeyAuthentication', header: hookHeader, token: hookToken },
          },
        }),
      });
      expect(res.status, 201);
      const id = idOf(Message.partial({ scope: true }).parse(await res.json()).self);
      if (!id) throw new TrackingError('no subscription id');
      return id;
    },
    async activate(id, secret) {
      const res = await doFetch(`${base}/subscription/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: headers({ 'DHL-API-Hook-Secret': secret }),
      });
      expect(res.status, 202);
    },
    async remove(id, secret) {
      const res = await doFetch(`${base}/subscription/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: headers({ 'DHL-API-Hook-Secret': secret }),
      });
      if (res.status !== 204 && res.status !== 404) throw new TrackingError(`HTTP ${String(res.status)}`);
    },
  };
}

/** In-memory push service for tests and local runs (ocs-integration §1). */
export function fakeDhlPush(): DhlPush & { subscriptions: Map<string, { awbs: string[]; active: boolean }> } {
  const subscriptions = new Map<string, { awbs: string[]; active: boolean }>();
  return {
    subscriptions,
    subscribe({ awbs }) {
      const id = `sub-${String(subscriptions.size + 1)}`;
      subscriptions.set(id, { awbs: [...awbs], active: false });
      return Promise.resolve(id);
    },
    activate(id) {
      const s = subscriptions.get(id);
      if (s) s.active = true;
      return Promise.resolve();
    },
    remove(id) {
      subscriptions.delete(id);
      return Promise.resolve();
    },
  };
}
