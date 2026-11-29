// DingTalk internal-app access token (07-integrations "Server credentials"): Client ID / Secret from the secret store
// → app token, cached until 5 minutes before expiry. Shared by the Drive and notices adapters. Never logged.
import { z } from 'zod';

export type DingtalkFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<{ status: number; json(): Promise<unknown> }>;

export interface AppToken {
  get(): Promise<string>;
  /** Forget the cached token after DingTalk rejects it. */
  reset(): void;
}

export class DingtalkAuthError extends Error {}

const TokenBody = z.object({ accessToken: z.string(), expireIn: z.number() });

export function appToken(
  config: { appKey: string; appSecret: string },
  options: { fetch?: DingtalkFetch; now?: () => number } = {},
): AppToken {
  const doFetch: DingtalkFetch = options.fetch ?? globalThis.fetch;
  const now = options.now ?? Date.now;
  let cached: { value: string; until: number } | null = null;
  return {
    async get() {
      if (cached && cached.until > now()) return cached.value;
      const res = await doFetch('https://api.dingtalk.com/v1.0/oauth2/accessToken', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ appKey: config.appKey, appSecret: config.appSecret }),
      });
      if (res.status !== 200) throw new DingtalkAuthError(`token HTTP ${String(res.status)}`);
      const t = TokenBody.parse(await res.json());
      cached = { value: t.accessToken, until: now() + (t.expireIn - 300) * 1000 };
      return t.accessToken;
    },
    reset() {
      cached = null;
    },
  };
}
