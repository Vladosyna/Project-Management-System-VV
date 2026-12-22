// forms.marketCode.confirm — MI-5 (D-37 decision 1): the right code confirms the person's e-mail and starts their
// session. Runs as the system. A wrong code returns `session: null` instead of an error, so that the attempt is counted.
import { z } from 'zod';
import { defineCommand, type CommandOutcome } from '../../kernel/index.ts';
import { marketLinkPolicy } from '../market-link.config.ts';
import { hashCode, hashSecret, newSecret } from '../market-secret.ts';
import { formsPermissions } from '../permissions.ts';
import {
  countMarketCodeAttempt,
  insertMarketSession,
  latestMarketCode,
  lockOpenMarketLink,
  markMarketCodeUsed,
} from '../repository.ts';

interface Confirmed {
  /** Null when the code was refused; the token is shown once, to the person's browser. */
  readonly session: { token: string; expiresAt: Date } | null;
}

export const confirmMarketCode = defineCommand({
  name: 'forms.marketCode.confirm',
  permission: formsPermissions.confirmMarketCode,
  input: z.object({
    token: z.string().min(20).max(200),
    email: z.email().max(254).toLowerCase(),
    code: z.string().regex(/^[0-9]{6}$/),
  }),
  describe: () => 'Confirm the one-time code of a person of the market',
  handle: async (ctx, i): Promise<CommandOutcome<Confirmed>> => {
    const refused: CommandOutcome<Confirmed> = { result: { session: null }, audit: null };
    const link = await lockOpenMarketLink(ctx.tx, hashSecret(i.token), ctx.now);
    if (!link) return refused;
    // Only the newest code counts, once, in time, with a few guesses.
    const code = await latestMarketCode(ctx.tx, link.id, i.email);
    if (!code || code.usedAt || code.expiresAt <= ctx.now) return refused;
    if (code.attempts >= marketLinkPolicy.codeAttempts) return refused;
    if (code.codeHash !== hashCode(code.id, i.code)) {
      await countMarketCodeAttempt(ctx.tx, code.id, code.attempts + 1);
      return refused;
    }
    await markMarketCodeUsed(ctx.tx, code.id, code.contributorId, ctx.now);
    const token = newSecret();
    // Never longer than the link itself.
    const until = ctx.now.getTime() + marketLinkPolicy.sessionHours * 3_600_000;
    const expiresAt = new Date(Math.min(until, link.expiresAt.getTime()));
    await insertMarketSession(ctx.tx, {
      id: ctx.newId(),
      contributorId: code.contributorId,
      tokenHash: hashSecret(token),
      createdAt: ctx.now,
      expiresAt,
    });
    return {
      result: { session: { token, expiresAt } },
      audit: {
        objectType: 'market_contributor',
        objectId: code.contributorId,
        clientId: link.clientId,
        before: null,
        after: { linkId: link.id, signedIn: true },
      },
    };
  },
});
