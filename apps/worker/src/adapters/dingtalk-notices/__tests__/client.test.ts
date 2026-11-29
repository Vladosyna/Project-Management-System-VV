// DingTalk work notices: guards (staff ids, OCS link, no e-mail, bounded text), token caching, batching, errors.
// A scripted fetch stands in for DingTalk; no network, test values only.
import { describe, expect, it } from 'vitest';
import * as notices from '../index.ts';
import { checkNotice, createDingtalkNotices, NoticeError, type WorkNotice } from '../client.ts';

const ORIGIN = 'https://ocs.example.test';
const base: WorkNotice = {
  staffUserIds: ['staff01'],
  title: 'New work item',
  text: 'Site check due',
  url: `${ORIGIN}/sites/1`,
};

function scripted(responses: { status: number; body: unknown }[]) {
  const calls: { url: string; body: string }[] = [];
  const fetch = (url: string, init: { body?: string }) => {
    calls.push({ url, body: init.body ?? '' });
    const next = responses.shift();
    if (!next) throw new Error('no more scripted responses');
    return Promise.resolve({ status: next.status, json: () => Promise.resolve(next.body) });
  };
  return { fetch, calls };
}
const tokenOk = { status: 200, body: { accessToken: 'tok-1', expireIn: 7200 } };
const sentOk = (id: number) => ({ status: 200, body: { errcode: 0, task_id: id } });
const config = { appKey: 'k', appSecret: 's', agentId: '1', ocsOrigin: ORIGIN };

describe('DingTalk work notices', () => {
  it('refuses anything that is not a short staff notice linking to OCS', () => {
    expect(() => {
      checkNotice(base, ORIGIN);
    }).not.toThrow();
    expect(() => {
      checkNotice({ ...base, staffUserIds: [] }, ORIGIN);
    }).toThrow(NoticeError);
    expect(() => {
      checkNotice({ ...base, staffUserIds: ['a b'] }, ORIGIN);
    }).toThrow('recipient');
    expect(() => {
      checkNotice({ ...base, url: 'https://elsewhere.test/x' }, ORIGIN);
    }).toThrow('OCS');
    expect(() => {
      checkNotice({ ...base, url: 'http://ocs.example.test/x' }, ORIGIN);
    }).toThrow('OCS');
    expect(() => {
      checkNotice({ ...base, text: 'write to someone@example.test' }, ORIGIN);
    }).toThrow('e-mail');
    expect(() => {
      checkNotice({ ...base, title: 'x'.repeat(61) }, ORIGIN);
    }).toThrow('title');
  });

  it('has no client- or partner-facing send path (ocs-integration §5)', () => {
    expect(Object.keys(notices).filter((k) => /client|partner|mail/i.test(k))).toEqual([]);
  });

  it('sends an action card, caches the token, batches by 100', async () => {
    const s = scripted([tokenOk, sentOk(11), sentOk(12), sentOk(13)]);
    const dt = createDingtalkNotices(config, { fetch: s.fetch, now: () => 0 });
    expect(await dt.send(base)).toEqual(['11']);
    const many = Array.from({ length: 150 }, (_, i) => `staff${String(i)}`);
    expect(await dt.send({ ...base, staffUserIds: many })).toEqual(['12', '13']);
    expect(s.calls.filter((c) => c.url.includes('accessToken'))).toHaveLength(1);
    const first = JSON.parse(s.calls[1]?.body ?? '{}') as { msg: { action_card: { single_url: string } } };
    expect(first.msg.action_card.single_url).toBe(`${ORIGIN}/sites/1`);
  });

  it('throws on a DingTalk error and refreshes the token after a token error', async () => {
    const s = scripted([
      tokenOk,
      { status: 200, body: { errcode: 88, errmsg: 'token' } },
      tokenOk,
      sentOk(2),
    ]);
    const dt = createDingtalkNotices(config, { fetch: s.fetch, now: () => 0 });
    await expect(dt.send(base)).rejects.toThrow('errcode 88');
    expect(await dt.send(base)).toEqual(['2']);
    expect(s.calls.filter((c) => c.url.includes('accessToken'))).toHaveLength(2);
  });
});
