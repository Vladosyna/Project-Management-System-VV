// DHL Shipment Tracking — Unified API (developer.dhl.com), read only (E14, D-34 N3). One GET per AWB; the API key
// comes from the secret store through the caller and is never logged, nor are response bodies. Retries on network
// errors, 429 and 5xx with backoff (ocs-integration §4). The status is mapped to OCS's shipment statuses here, so
// core only ever sees OCS values. Fields follow DHL's OpenAPI spec v1.5.8 (servers: api-eu.dhl.com production,
// api-sandbox.dhl.com test). Only status, dates and DHL's event text are read; sender/receiver data is ignored.
import { z } from 'zod';

export type TrackedStatus = 'planned' | 'in_transit' | 'customs_hold' | 'delivered' | 'returned' | 'lost';

export interface Tracking {
  readonly status: TrackedStatus;
  /** Estimated delivery (YYYY-MM-DD), when DHL gives one. */
  readonly eta: string | null;
  readonly deliveredOn: string | null;
  /** DHL's own short description of the latest event (no personal data is read). */
  readonly description: string | null;
  readonly at: string | null;
}

export interface DhlTracking {
  track(awb: string): Promise<Tracking | null>;
}

export class TrackingError extends Error {}

const Event = z.object({
  timestamp: z.string().optional(),
  statusCode: z.string().optional(),
  status: z.string().optional(),
  description: z.string().optional(),
});
/** One UTAPI shipment — the same shape in a pull response and in a push message. Only the fields OCS uses. */
export const Shipment = z.object({
  id: z.string().optional(),
  status: Event.optional(),
  estimatedTimeOfDelivery: z.string().optional(),
  estimatedDeliveryTimeFrame: z.object({ estimatedThrough: z.string().optional() }).optional(),
  returnFlag: z.boolean().optional(),
  events: z.array(Event).optional(),
});
const Body = z.object({ shipments: z.array(Shipment).default([]) });

const day = (iso: string | undefined) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : null);

/** DHL statusCode (pre-transit / transit / delivered / failure / unknown) and its text → OCS status. */
export function mapStatus(code: string | undefined, text: string | undefined): TrackedStatus {
  const t = (text ?? '').toLowerCase();
  if (code === 'delivered') return 'delivered';
  if (/customs|clearance/.test(t) && !/released|cleared/.test(t)) return 'customs_hold';
  if (/return(ed)? to (the )?(shipper|sender)/.test(t)) return 'returned';
  if (code === 'failure' && /lost|missing/.test(t)) return 'lost';
  if (code === 'pre-transit') return 'planned';
  return 'in_transit';
}

/** A UTAPI shipment → OCS tracking state. Shared by the pull client and the push receiver. */
export function toTracking(s: z.infer<typeof Shipment>): Tracking {
  const latest = s.status ?? s.events?.[0];
  const mapped = mapStatus(latest?.statusCode, `${latest?.status ?? ''} ${latest?.description ?? ''}`);
  const status = s.returnFlag && mapped !== 'delivered' ? 'returned' : mapped;
  return {
    status,
    eta: day(s.estimatedTimeOfDelivery) ?? day(s.estimatedDeliveryTimeFrame?.estimatedThrough),
    deliveredOn: status === 'delivered' ? day(latest?.timestamp) : null,
    description: latest?.description ?? latest?.status ?? null,
    at: latest?.timestamp ?? null,
  };
}

export type Fetch = (
  url: string,
  init: { method?: string; headers: Record<string, string>; body?: string },
) => Promise<{ status: number; json(): Promise<unknown> }>;

export function createDhlTracking(
  config: { apiKey: string; baseUrl?: string },
  options: { fetch?: Fetch; attempts?: number; sleep?: (ms: number) => Promise<void> } = {},
): DhlTracking {
  const doFetch: Fetch = options.fetch ?? globalThis.fetch;
  const attempts = options.attempts ?? 3;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const base = (config.baseUrl ?? 'https://api-eu.dhl.com').replace(/\/$/, '');
  return {
    async track(awb) {
      const url = `${base}/track/shipments?trackingNumber=${encodeURIComponent(awb)}`;
      for (let attempt = 1; ; attempt++) {
        let res;
        try {
          res = await doFetch(url, { headers: { 'DHL-API-Key': config.apiKey, accept: 'application/json' } });
        } catch {
          if (attempt >= attempts) throw new TrackingError('network error');
          await sleep(500 * 2 ** attempt);
          continue;
        }
        if (res.status === 404) return null;
        if ((res.status === 429 || res.status >= 500) && attempt < attempts) {
          await sleep(500 * 2 ** attempt);
          continue;
        }
        if (res.status !== 200) throw new TrackingError(`HTTP ${String(res.status)}`);
        const s = Body.parse(await res.json()).shipments[0];
        return s ? toTracking(s) : null;
      }
    },
  };
}

/** In-memory tracking for tests and local runs (ocs-integration §1). */
export function fakeDhlTracking(
  world: Record<string, Tracking> = {},
): DhlTracking & { world: Record<string, Tracking> } {
  return { world, track: (awb) => Promise.resolve(world[awb] ?? null) };
}
