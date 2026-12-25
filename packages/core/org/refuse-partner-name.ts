// org — partners are anonymous to clients (CLAUDE.md §3 rule 5): called by every command whose text the client or its
// market will read. It refuses the text; the person writes it again. Archived installers count too.
import { RuleViolation, type CommandContext } from '../kernel/index.ts';
import { partnerNames } from './repository.ts';
import { partnerNamed } from './rules/partner-name.ts';

export async function refusePartnerName(tx: CommandContext['tx'], ...texts: (string | null | undefined)[]) {
  const written = texts.filter((t) => typeof t === 'string');
  if (written.length === 0) return;
  const name = partnerNamed(await partnerNames(tx), written);
  if (name !== undefined)
    throw new RuleViolation(
      'CLAUDE.md §3 rule 5',
      `the client will read this and it names an installer (${name}); write "the installer" or Partner A, B, C`,
    );
}
