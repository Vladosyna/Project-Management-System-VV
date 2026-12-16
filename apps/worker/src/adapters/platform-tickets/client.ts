// Platform ticket centre client (D-65): reads every ticket of one centre through the platform gateway. Read only.
// appkey → token (2 h) → list of centres, each with its own token (8 h) → ticket pages. Credentials come from the
// secret store through the caller; errors name the step and the status, never a token, an address or a body.
import type { z } from 'zod';
import { Center, Envelope, Page, TokenData, type CenterTicket } from './schema.ts';

export interface TicketCredentials {
  /** The platform gateway, including its path prefix. */
  readonly baseUrl: string;
  readonly appkey: string;
  /** Id of the ticket centre on the platform. */
  readonly centerId: number;
}

export interface PlatformTickets {
  /** Every ticket of the centre, or an error: never a partial list. */
  allTickets(): Promise<CenterTicket[]>;
}

export class TicketCenterError extends Error {}

interface Init {
  method: string;
  headers: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
}
type Fetch = (url: string, init: Init) => Promise<{ status: number; json(): Promise<unknown> }>;

export interface ClientOptions {
  readonly fetch?: Fetch;
  /** Attempts per request on network errors and 5xx (with backoff). Default 3. */
  readonly attempts?: number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly now?: () => number;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 200;
/** Renewed well before their token's two hours end. */
const SESSION_MS = 90 * 60_000;

interface Session {
  readonly headers: Record<string, string>;
  readonly until: number;
}

export function createPlatformTickets(
  creds: TicketCredentials,
  options: ClientOptions = {},
): PlatformTickets {
  const doFetch: Fetch = options.fetch ?? globalThis.fetch;
  const attempts = options.attempts ?? 3;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = options.now ?? Date.now;
  const base = creds.baseUrl.replace(/\/$/, '');
  let session: Session | undefined;

  async function call<T extends z.ZodType>(
    step: string,
    path: string,
    init: Init,
    schema: T,
  ): Promise<z.output<T>> {
    for (let attempt = 1; ; attempt++) {
      let failure: string;
      try {
        const res = await doFetch(`${base}${path}`, { ...init, signal: AbortSignal.timeout(30_000) });
        if (res.status < 500) {
          if (res.status !== 200) throw new TicketCenterError(`${step}: HTTP ${String(res.status)}`);
          // They may answer HTTP 200 with an error code and no data.
          const answer = Envelope.safeParse(await res.json()).data;
          if (answer && answer.code !== 200)
            throw new TicketCenterError(`${step}: code ${String(answer.code)}`);
          const data = schema.safeParse(answer?.data);
          if (!data.success) throw new TicketCenterError(`${step}: unexpected response shape`);
          return data.data;
        }
        failure = `HTTP ${String(res.status)}`;
      } catch (err) {
        if (err instanceof TicketCenterError) throw err;
        failure = 'unreachable';
      }
      if (attempt >= attempts) throw new TicketCenterError(`${step}: ${failure}`);
      await sleep(500 * 2 ** (attempt - 1));
    }
  }

  async function open(): Promise<Session> {
    const { token } = await call(
      'token',
      '/open/token',
      { method: 'POST', headers: { 'content-type': 'text/plain' }, body: creds.appkey },
      TokenData,
    );
    const centers = await call(
      'centres',
      '/api/ticket-auth/token',
      { method: 'POST', headers: { Token: token, 'content-type': 'application/json' }, body: '{}' },
      Center.array(),
    );
    const center = centers.find((c) => c.id === creds.centerId);
    if (!center?.token) throw new TicketCenterError('centres: the ticket centre is not available');
    return {
      headers: {
        Token: token,
        'ticket-authorization': `Bearer ${center.token}`,
        'Ticket-Server': center.baseUrl,
      },
      until: now() + SESSION_MS,
    };
  }

  async function readAll(): Promise<CenterTicket[]> {
    if (!session || now() >= session.until) session = await open();
    const found = new Map<string, CenterTicket>();
    for (let page = 1; page <= MAX_PAGES; page++) {
      const path = `/api/v1/tickets/ops/list?scope=all&page=${String(page)}&pageSize=${String(PAGE_SIZE)}`;
      const { records, total } = await call('list', path, { method: 'GET', headers: session.headers }, Page);
      // A ticket created while the pages are read moves the others down: the same ticket may come twice.
      for (const r of records) found.set(r.externalId, r);
      if (found.size >= total) return [...found.values()];
      if (records.length === 0) break;
    }
    throw new TicketCenterError('list: incomplete');
  }

  return {
    async allTickets() {
      const reused = session !== undefined;
      try {
        return await readAll();
      } catch (err) {
        // A reused session may have been ended on their side (a new appkey, a restart): sign in again, once.
        session = undefined;
        if (!reused) throw err;
        return readAll();
      }
    },
  };
}
