// forms.marketLink.create — MI-5 (D-37 decision 1): a PM or director issues the link of one client's market (country).
// The token is returned once; OCS keeps only its hash. A person sends it: OCS never does (CLAUDE.md §3 rule 4). Nothing
// opens with the link before the security review (03-engineering-rules §7).
import { z } from 'zod';
import {
  Conflict,
  defineCommand,
  Forbidden,
  NotFound,
  RuleViolation,
  ValidationFailed,
} from '../../kernel/index.ts';
import { marketLinkPolicy } from '../market-link.config.ts';
import { hashSecret, newSecret } from '../market-secret.ts';
import { formsPermissions } from '../permissions.ts';
import { activeMarketLink, hasActiveStoreIn, insertMarketLink, revokeMarketLinkRow } from '../repository.ts';

const DAY_MS = 86_400_000;

export const createMarketLink = defineCommand({
  name: 'forms.marketLink.create',
  permission: formsPermissions.createMarketLink,
  input: z.object({
    clientId: z.uuid(),
    countryCode: z.string().regex(/^[A-Z]{2}$/),
    /** The last day the link works: the end of the rollout plus 30 days. */
    lastDay: z.iso.date(),
    /** D-99: whose people may sign in: the part after the @ of the client's addresses. */
    emailDomains: z
      .array(
        z
          .string()
          .trim()
          .toLowerCase()
          .max(200)
          .regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, 'a domain such as client-a.example'),
      )
      .min(1)
      .max(marketLinkPolicy.maxDomains),
  }),
  describe: (i) => `Issue the market link of client ${i.clientId} in ${i.countryCode} until ${i.lastDay}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('forms.marketLink.create (a person, not an AI agent)');
    const expiresAt = new Date(Date.parse(i.lastDay) + DAY_MS);
    const days = (expiresAt.getTime() - ctx.now.getTime()) / DAY_MS;
    if (days <= 0 || days > marketLinkPolicy.maxDays + 1)
      throw new ValidationFailed([
        { path: 'lastDay', message: `from today to ${String(marketLinkPolicy.maxDays)} days ahead` },
      ]);
    const emailDomains = [...new Set(i.emailDomains)];
    const free = emailDomains.find((d) => (marketLinkPolicy.openToAll as readonly string[]).includes(d));
    if (free !== undefined)
      throw new RuleViolation('D-99', `anyone can have an address at ${free}; name the client's own domain`);
    if (!(await hasActiveStoreIn(ctx.tx, i.clientId, i.countryCode)))
      throw new NotFound('market', `${i.clientId} ${i.countryCode}`);
    const current = await activeMarketLink(ctx.tx, i.clientId, i.countryCode);
    if (current && current.expiresAt > ctx.now)
      throw new Conflict('this market already has a link; revoke it before issuing a new one');
    // An expired link opens nothing any more; closing it frees the market for the new one.
    if (current) await revokeMarketLinkRow(ctx.tx, current.id, ctx.actor.id, ctx.now);
    const token = newSecret();
    const row = {
      id: ctx.newId(),
      clientId: i.clientId,
      countryCode: i.countryCode,
      emailDomains,
      expiresAt,
      createdBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    if (!(await insertMarketLink(ctx.tx, { ...row, tokenHash: hashSecret(token) })))
      throw new Conflict('someone else issued a link for this market; reload');
    ctx.emit('forms.marketLink.created', { linkId: row.id, countryCode: i.countryCode }, i.clientId);
    return {
      result: { id: row.id, token, expiresAt: expiresAt.toISOString() },
      // The audit never holds the token or its hash.
      audit: { objectType: 'market_link', objectId: row.id, clientId: i.clientId, before: null, after: row },
    };
  },
});
