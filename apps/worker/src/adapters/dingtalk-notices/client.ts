// DingTalk work notices (E9, 07-integrations "V1 work notices"): new work item, ETA due, alert hit, to STAFF only,
// each with a deep link back to OCS. Recipients are DingTalk user ids of OCS staff accounts: the caller resolves them
// from OCS users; there is no way to address a client or partner here (CLAUDE.md rule 4, ocs-integration §5).
// Text is a short title plus the OCS link, no client personal data (CLAUDE.md rule 7). App key/secret come from the
// secret store; the access token is cached until shortly before expiry and never logged.
import { z } from 'zod';

export const MAX_RECIPIENTS = 100; // DingTalk limit per asyncsend_v2 call
const TITLE_MAX = 60;
const TEXT_MAX = 500;

export interface WorkNotice {
  /** DingTalk user ids of OCS staff (resolved by the caller from internal users only). */
  readonly staffUserIds: readonly string[];
  readonly title: string;
  readonly text: string;
  /** Deep link into OCS; must be the deployment's own https origin. */
  readonly url: string;
}

export interface DingtalkNotices {
  /** Returns DingTalk's task id per batch of ≤100 recipients. */
  send(notice: WorkNotice): Promise<string[]>;
}

export class NoticeError extends Error {}

type Fetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ status: number; json(): Promise<unknown> }>;

const TokenBody = z.object({ accessToken: z.string(), expireIn: z.number() });
const SendBody = z.object({
  errcode: z.number(),
  errmsg: z.string().optional(),
  task_id: z.number().optional(),
});

/** Word with something@something.tld: plain string scan, no regex over free text (semgrep regex_dos). */
function hasEmailAddress(text: string): boolean {
  return text.split(/\s+/).some((word) => {
    const at = word.indexOf('@');
    return at > 0 && word.indexOf('.', at + 2) > at + 1;
  });
}

/** Checks a notice before anything leaves OCS: staff ids only, link to OCS only, bounded text. */
export function checkNotice(n: WorkNotice, ocsOrigin: string): void {
  if (n.staffUserIds.length === 0) throw new NoticeError('no recipients');
  if (n.staffUserIds.some((id) => !/^[A-Za-z0-9_-]{1,64}$/.test(id)))
    throw new NoticeError('bad recipient id');
  if (!n.title.trim() || n.title.length > TITLE_MAX) throw new NoticeError('title 1..60 chars');
  if (n.text.length > TEXT_MAX) throw new NoticeError('text over 500 chars');
  if (hasEmailAddress(`${n.title} ${n.text}`)) throw new NoticeError('no e-mail addresses in notices');
  let link: URL;
  try {
    link = new URL(n.url);
  } catch {
    throw new NoticeError('bad link');
  }
  if (link.origin !== new URL(ocsOrigin).origin || link.protocol !== 'https:')
    throw new NoticeError('link must point to OCS');
}

export function createDingtalkNotices(
  config: { appKey: string; appSecret: string; agentId: string; ocsOrigin: string },
  options: { fetch?: Fetch; now?: () => number } = {},
): DingtalkNotices {
  const doFetch: Fetch = options.fetch ?? globalThis.fetch;
  const now = options.now ?? Date.now;
  let token: { value: string; until: number } | null = null;

  async function accessToken(): Promise<string> {
    if (token && token.until > now()) return token.value;
    const res = await doFetch('https://api.dingtalk.com/v1.0/oauth2/accessToken', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ appKey: config.appKey, appSecret: config.appSecret }),
    });
    if (res.status !== 200) throw new NoticeError(`token HTTP ${String(res.status)}`);
    const t = TokenBody.parse(await res.json());
    token = { value: t.accessToken, until: now() + (t.expireIn - 300) * 1000 };
    return t.accessToken;
  }

  return {
    async send(notice) {
      checkNotice(notice, config.ocsOrigin);
      const ids: string[] = [];
      for (let i = 0; i < notice.staffUserIds.length; i += MAX_RECIPIENTS) {
        const batch = notice.staffUserIds.slice(i, i + MAX_RECIPIENTS);
        const at = await accessToken();
        const res = await doFetch(
          `https://oapi.dingtalk.com/topapi/message/corpconversation/asyncsend_v2?access_token=${encodeURIComponent(at)}`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              agent_id: config.agentId,
              userid_list: batch.join(','),
              msg: {
                msgtype: 'action_card',
                action_card: {
                  title: notice.title,
                  markdown: `### ${notice.title}\n\n${notice.text}`,
                  single_title: 'OCS',
                  single_url: notice.url,
                },
              },
            }),
          },
        );
        if (res.status !== 200) throw new NoticeError(`send HTTP ${String(res.status)}`);
        const body = SendBody.parse(await res.json());
        if (body.errcode !== 0) {
          if (body.errcode === 88 || body.errcode === 40014) token = null; // token rejected: fetch a new one next time
          throw new NoticeError(`DingTalk errcode ${String(body.errcode)}`);
        }
        ids.push(String(body.task_id ?? ''));
      }
      return ids;
    },
  };
}

/** In-memory notices for tests and local runs (ocs-integration §1). Applies the same checks as the real client. */
export function fakeDingtalkNotices(
  ocsOrigin = 'https://ocs.example.test',
): DingtalkNotices & { sent: WorkNotice[] } {
  const sent: WorkNotice[] = [];
  return {
    sent,
    send(notice) {
      checkNotice(notice, ocsOrigin);
      sent.push(notice);
      return Promise.resolve([`fake-${String(sent.length)}`]);
    },
  };
}
