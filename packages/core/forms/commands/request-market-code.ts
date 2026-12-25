// forms.marketCode.request — MI-5 (D-37 decision 1, D-73): a person opening a market link gives their name and e-mail and
// gets a one-time code by e-mail. Runs as the system; the caller e-mails the code and never shows it. The result does
// not say whether the person is already known.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { marketLinkPolicy } from '../market-link.config.ts';
import { hashCode, hashSecret, newCode } from '../market-secret.ts';
import { formsPermissions } from '../permissions.ts';
import {
  insertMarketCode,
  lockOpenMarketLink,
  marketContributorFor,
  recentMarketCodes,
} from '../repository.ts';

export const requestMarketCode = defineCommand({
  name: 'forms.marketCode.request',
  permission: formsPermissions.requestMarketCode,
  input: z.object({
    token: z.string().min(20).max(200),
    name: z.string().trim().min(1).max(100),
    email: z.email().max(254).toLowerCase(),
  }),
  describe: () => 'Send a one-time code to a person of the market',
  handle: async (ctx, i) => {
    // The lock on the link also makes the limits below hold for calls at the same moment.
    const link = await lockOpenMarketLink(ctx.tx, hashSecret(i.token), ctx.now);
    if (!link) throw new NotFound('market_link', 'this link is closed');
    // D-99: a forwarded link opens nothing outside the client's own mail domains.
    if (!link.emailDomains.includes(i.email.slice(i.email.lastIndexOf('@') + 1)))
      throw new RuleViolation('D-99', 'this link is not for this e-mail address');
    const person = await marketContributorFor(ctx.tx, {
      id: ctx.newId(),
      linkId: link.id,
      name: i.name,
      email: i.email,
      createdAt: ctx.now,
    });
    const recent = await recentMarketCodes(ctx.tx, link.id, new Date(ctx.now.getTime() - 3_600_000));
    if (
      recent.length >= marketLinkPolicy.codesPerLinkHour ||
      recent.filter((c) => c.contributorId === person.id).length >= marketLinkPolicy.codesPerPersonHour
    )
      throw new Conflict('too many codes were sent; try again in an hour');
    const [id, code] = [ctx.newId(), newCode()];
    const expiresAt = new Date(ctx.now.getTime() + marketLinkPolicy.codeMinutes * 60_000);
    await insertMarketCode(ctx.tx, {
      id,
      contributorId: person.id,
      codeHash: hashCode(id, code),
      createdAt: ctx.now,
      expiresAt,
    });
    return {
      result: { email: i.email, code, expiresAt },
      // Neither the code nor the address: the contributor's row holds the address.
      audit: {
        objectType: 'market_contributor',
        objectId: person.id,
        clientId: link.clientId,
        before: null,
        after: { linkId: link.id, codeSent: true },
      },
    };
  },
});
