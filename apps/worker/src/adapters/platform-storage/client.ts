// The platform's shipped devices (Storage → 出库管理, D-77, docs/ocs/integrations/platform-storage-out-api.md): serial
// number, device ID, material code and MAC, for the factory list. Read only: one GET, never their import, storage-out
// or return actions. Errors name the step and the status, never a token, an address or a body.
import { z } from 'zod';

export interface ShippedDevice {
  readonly sn: string;
  readonly deviceId: string;
  readonly model: string | null;
  readonly mac: string | null;
}
export interface PlatformStorage {
  /** Every device shipped on this day (YYYY-MM-DD), or an error: never a partial list. */
  shippedOn(day: string): Promise<ShippedDevice[]>;
}
export class PlatformStorageError extends Error {}

type Fetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal },
) => Promise<{ status: number; json(): Promise<unknown> }>;

const Token = z.object({ token: z.string().min(1) });
const text = z
  .string()
  .nullish()
  .transform((v) => v?.trim() ?? '');
const Page = z.object({
  total: z.number().int().min(0),
  // Only what the factory list keeps: the contract and its title, which may name a client, never leave the adapter.
  records: z.array(
    z.object({ id: z.number(), serialNum: text, deviceId: text, materialNum: text, mac: text }),
  ),
});
const Envelope = z.object({ code: z.number(), data: z.unknown() });

const PAGE_SIZE = 200;
/** More than this on one day means that the day filter was not applied. */
const MAX_PER_DAY = 5000;
/** Rows of one day come in no fixed order between pages, so a page may repeat rows and miss others: read again. */
const PASSES = 4;
/** Renewed well before the token's two hours end. */
const SESSION_MS = 90 * 60_000;

export function createPlatformStorage(
  creds: { readonly baseUrl: string; readonly appkey: string },
  options: { readonly fetch?: Fetch; readonly now?: () => number } = {},
): PlatformStorage {
  const doFetch: Fetch = options.fetch ?? globalThis.fetch;
  const now = options.now ?? Date.now;
  const base = creds.baseUrl.replace(/\/$/, '');
  let session: { token: string; until: number } | undefined;

  async function call<T extends z.ZodType>(
    step: string,
    path: string,
    init: Parameters<Fetch>[1],
    schema: T,
  ): Promise<z.output<T>> {
    const res = await doFetch(`${base}${path}`, { ...init, signal: AbortSignal.timeout(20_000) }).catch(
      () => {
        throw new PlatformStorageError(`${step}: unreachable`);
      },
    );
    if (res.status !== 200) throw new PlatformStorageError(`${step}: HTTP ${String(res.status)}`);
    // They may answer HTTP 200 with an error code and no data.
    const answer = Envelope.safeParse(await res.json().catch(() => null)).data;
    if (answer && answer.code !== 200) throw new PlatformStorageError(`${step}: code ${String(answer.code)}`);
    const data = schema.safeParse(answer?.data);
    if (!data.success) throw new PlatformStorageError(`${step}: unexpected response shape`);
    return data.data;
  }

  async function readDay(day: string): Promise<ShippedDevice[]> {
    if (!session || now() >= session.until) {
      const init = { method: 'POST', headers: { 'content-type': 'text/plain' }, body: creds.appkey };
      const { token } = await call('token', '/open/token', init, Token);
      session = { token, until: now() + SESSION_MS };
    }
    const init = { method: 'GET', headers: { Token: session.token } };
    const found = new Map<number, ShippedDevice>();
    for (let pass = 1; pass <= PASSES; pass++) {
      for (let page = 1, pages = 1; page <= pages; page++) {
        const query = `status=2&recDate=${day}&pageNum=${String(page)}&pageSize=${String(PAGE_SIZE)}`;
        const { records, total } = await call('list', `/api/device?${query}`, init, Page);
        if (total > MAX_PER_DAY) throw new PlatformStorageError('list: too many rows for one day');
        for (const r of records)
          found.set(r.id, {
            sn: r.serialNum,
            deviceId: r.deviceId,
            model: r.materialNum || null,
            mac: r.mac || null,
          });
        if (found.size >= total) return [...found.values()].filter((d) => d.sn && d.deviceId);
        pages = Math.ceil(total / PAGE_SIZE);
      }
    }
    throw new PlatformStorageError('list: incomplete');
  }

  return {
    async shippedOn(day) {
      const reused = session !== undefined;
      try {
        return await readDay(day);
      } catch (err) {
        // A reused token may have been ended on their side (a new appkey, a restart): sign in again, once.
        session = undefined;
        if (!reused) throw err;
        return readDay(day);
      }
    },
  };
}
