// /api/market — the market's own page (MI-5, D-37 decision 1, 03-engineering-rules §7 "Scoped external token"). Outside
// the staff session: a person signs in with the link and a one-time code e-mailed to them (D-73) and gets a cookie that
// opens only these routes. Closed (404) until the security review switches market access on (core/permissions). Tokens,
// codes and addresses are never logged.
import { Hono, type Context, type Env } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Actor } from '@ocs/contracts';
import {
  addMarketComment,
  confirmMarketCode,
  marketActor,
  marketFilePolicy,
  marketForms,
  proposeStore,
  requestMarketCode,
  saveMarketAnswers,
  submitMarketForm,
  takeBackMarketFile,
} from '@ocs/core/forms';
import { marketCrews } from '@ocs/core/installers';
import { systemActor, type Kernel } from '@ocs/core/kernel';
import type { Mailer } from './mailer.ts';
import { receiveMarketFile, type MarketFileStore } from './market-files.ts';

export interface MarketOptions {
  readonly kernel: Kernel;
  readonly publicUrl: string;
  readonly mailer?: Mailer | undefined;
  /** Without it, the page offers no files. */
  readonly files?: MarketFileStore | undefined;
  /** The header the proxy sets to the client address; without it all callers share one limit. */
  readonly clientIpHeader?: string | undefined;
}

const COOKIE = 'ocs_market';
const SIGN_IN = ['/code', '/session'] as const;
/** A form with one file: the file and a little around it. */
const UPLOAD_BYTES = marketFilePolicy.maxBytes + 64 * 1024;
/** Per client address and minute: signing in, files, and everything else. In memory, like the staff sign-in limits. */
const LIMITS = { signIn: 10, upload: 60, page: 300 } as const;

function limiter() {
  let minute = 0;
  let hits = new Map<string, number>();
  return (key: string, max: number) => {
    const current = Math.floor(Date.now() / 60_000);
    if (current !== minute) {
      minute = current;
      hits = new Map();
    }
    const n = (hits.get(key) ?? 0) + 1;
    hits.set(key, n);
    return n <= max;
  };
}

export function marketRoutes(options: MarketOptions): Hono<{ Variables: { market: Actor } }> {
  const { kernel, mailer } = options;
  const url = new URL(options.publicUrl);
  const cookie = {
    path: `${url.pathname.replace(/\/+$/, '')}/api/market`,
    httpOnly: true,
    sameSite: 'Strict',
    secure: url.protocol === 'https:',
  } as const;
  const system = systemActor('market-link');
  const allowed = limiter();
  const app = new Hono<{ Variables: { market: Actor } }>();

  const maxBody = (maxSize: number) =>
    bodyLimit({ maxSize, onError: (c) => c.json({ error: 'too_big' }, 413) });
  const [smallBody, fileBody] = [maxBody(256 * 1024), maxBody(UPLOAD_BYTES)];
  app.use('*', async (c, next) => {
    const address = (options.clientIpHeader && c.req.header(options.clientIpHeader)) ?? 'shared';
    const signIn = c.req.method === 'POST' && SIGN_IN.some((end) => c.req.path.endsWith(end));
    const upload = c.req.method === 'POST' && c.req.path.endsWith('/files');
    const kind = signIn ? 'signIn' : upload ? 'upload' : 'page';
    if (!allowed(`${kind} ${address}`, LIMITS[kind])) return c.json({ error: 'too_many' }, 429);
    // A write comes from our own page only.
    if (c.req.method !== 'GET' && c.req.header('origin') !== url.origin)
      return c.json({ error: 'forbidden' }, 403);
    c.header('cache-control', 'no-store');
    return (upload ? fileBody : smallBody)(c as Context<Env, string>, next);
  });

  app.post('/code', async (c) => {
    if (!mailer) return c.json({ error: 'mail_off' }, 503);
    const { email, code, expiresAt } = await kernel.execute(
      requestMarketCode,
      system,
      await c.req.json<unknown>(),
      'web',
    );
    const sent = await mailer.sendCode(email, code, expiresAt);
    return sent ? c.json({ expiresAt }, 202) : c.json({ error: 'mail_failed' }, 502);
  });

  app.post('/session', async (c) => {
    const { session } = await kernel.execute(confirmMarketCode, system, await c.req.json<unknown>(), 'web');
    if (!session) return c.json({ error: 'wrong_code' }, 401);
    setCookie(c, COOKIE, session.token, { ...cookie, expires: session.expiresAt });
    return c.json({ expiresAt: session.expiresAt }, 201);
  });

  app.post('/sign-out', (c) => {
    deleteCookie(c, COOKIE, cookie);
    return c.json({ ok: true });
  });

  app.use('/forms/*', async (c, next) => {
    const session = getCookie(c as Context, COOKIE);
    const actor =
      session && session.length >= 20 && session.length <= 200
        ? await kernel.read(marketActor, system, { session })
        : null;
    if (!actor) return c.json({ error: 'unauthenticated' }, 401);
    c.set('market', actor);
    await next();
    return undefined;
  });
  app.get('/forms/all', async (c) => {
    const page = await kernel.read(marketForms, c.get('market'), {});
    const { visits } = await kernel.read(marketCrews, c.get('market'), {});
    return c.json({ ...page, visits, files: options.files !== undefined });
  });
  app.post('/forms/stores', async (c) =>
    c.json(await kernel.execute(proposeStore, c.get('market'), await c.req.json<unknown>(), 'web'), 201),
  );
  app.post('/forms/:requestId/answers', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), requestId: c.req.param('requestId') };
    return c.json(await kernel.execute(saveMarketAnswers, c.get('market'), input, 'web'));
  });
  app.post('/forms/:requestId/submit', async (c) =>
    c.json(await kernel.execute(submitMarketForm, c.get('market'), c.req.param(), 'web')),
  );
  app.post('/forms/:requestId/comments', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), requestId: c.req.param('requestId') };
    return c.json(await kernel.execute(addMarketComment, c.get('market'), input, 'web'), 201);
  });
  app.post('/forms/:requestId/files', async (c) => {
    if (!options.files) return c.json({ error: 'files_off' }, 503);
    const form = await c.req.formData();
    const out = await receiveMarketFile(
      kernel,
      options.files,
      c.get('market'),
      c.req.param('requestId'),
      form,
    );
    return c.json(out.body, out.status);
  });
  app.post('/forms/:requestId/files/:fileId/take-back', async (c) =>
    c.json(await kernel.execute(takeBackMarketFile, c.get('market'), c.req.param(), 'web')),
  );
  return app;
}
