// Contract of the shipped-devices list (docs/ocs/integrations/platform-storage-out-api.md §3). Invented data only.
import { describe, expect, it } from 'vitest';
import { createPlatformStorage } from '../index.ts';

const DAY = '2026-12-01';
const row = (id: number) => ({
  id,
  contractNo: 'SC2026120001',
  contractName: 'Client A, Site 001',
  serialNum: `SN${String(id)}`,
  deviceId: `1A2B-3C4D-5E6F-${String(id).padStart(4, '0')}`,
  mac: 'aa-bb-cc-dd-ee-ff',
  materialNum: '04.X.00000',
});
/** A server that answers the token call, then the list by `page`. */
function server(list: (page: number, call: number) => { status?: number; code?: number; data?: unknown }) {
  const calls: { url: string; method: string; token: string | undefined }[] = [];
  let lists = 0;
  const fetch = (url: string, init: { method: string; headers: Record<string, string> }) => {
    calls.push({ url, method: init.method, token: init.headers.Token });
    if (url.endsWith('/open/token'))
      return Promise.resolve({
        status: 200,
        json: () => Promise.resolve({ code: 200, data: { token: 'test-token' } }),
      });
    lists += 1;
    const { status = 200, code = 200, data } = list(Number(new URL(url).searchParams.get('pageNum')), lists);
    return Promise.resolve({ status, json: () => Promise.resolve({ code, data }) });
  };
  const storage = createPlatformStorage(
    { baseUrl: 'https://platform.test/x/', appkey: 'test-key' },
    { fetch },
  );
  return { storage, calls };
}

describe('platform storage', () => {
  it('reads one day of shipped devices; the contract never leaves the adapter', async () => {
    const { storage, calls } = server(() => ({ data: { total: 1, records: [row(1)] } }));
    expect(await storage.shippedOn(DAY)).toEqual([
      { sn: 'SN1', deviceId: '1A2B-3C4D-5E6F-0001', model: '04.X.00000', mac: 'aa-bb-cc-dd-ee-ff' },
    ]);
    expect(calls[1]).toMatchObject({
      url: `https://platform.test/x/api/device?status=2&recDate=${DAY}&pageNum=1&pageSize=200`,
      method: 'GET',
      token: 'test-token',
    });
  });

  it('pages that repeat rows are read again until every row is there', async () => {
    const all = Array.from({ length: 250 }, (_, i) => row(i + 1));
    // First pass: page 2 repeats rows of page 1; second pass gives the rest.
    const { storage } = server((page, call) => ({
      data: {
        total: 250,
        records: page === 1 ? all.slice(0, 200) : call > 2 ? all.slice(200) : all.slice(0, 50),
      },
    }));
    expect(await storage.shippedOn(DAY)).toHaveLength(250);
  });

  it('never gives a partial list', async () => {
    const short = server(() => ({ data: { total: 2, records: [row(1)] } }));
    await expect(short.storage.shippedOn(DAY)).rejects.toThrow('list: incomplete');
    const unfiltered = server(() => ({ data: { total: 39_000, records: [row(1)] } }));
    await expect(unfiltered.storage.shippedOn(DAY)).rejects.toThrow('too many rows');
  });

  it('a row without a device ID is left out', async () => {
    const { storage } = server(() => ({
      data: { total: 2, records: [row(1), { ...row(2), deviceId: null }] },
    }));
    expect(await storage.shippedOn(DAY)).toHaveLength(1);
  });

  it('errors name the step only; an ended token is renewed once', async () => {
    const down = server(() => ({ status: 502 }));
    await expect(down.storage.shippedOn(DAY)).rejects.toThrow(/^list: HTTP 502$/);
    const ended = server((_, call) =>
      call === 2 ? { code: 401 } : { data: { total: 1, records: [row(1)] } },
    );
    await ended.storage.shippedOn(DAY);
    expect(await ended.storage.shippedOn(DAY)).toHaveLength(1);
    expect(ended.calls.filter((c) => c.url.endsWith('/open/token'))).toHaveLength(2);
  });
});
