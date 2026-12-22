// R45 (I6, D-58) — evaluator. Reads only ./access-expiry.config.ts. Decides; never throws.
import { accessExpiryRule } from './access-expiry.config.ts';

export type AccessState = 'held' | 'expiring' | 'expired' | 'holder_left' | 'revoked';

export function accessState(input: {
  readonly expiresOn: string | null;
  readonly revokedOn: string | null;
  readonly holderLeft: boolean;
  /** YYYY-MM-DD */
  readonly today: string;
}): AccessState {
  if (input.revokedOn !== null) return 'revoked';
  if (input.holderLeft) return 'holder_left';
  if (input.expiresOn === null) return 'held';
  if (input.expiresOn < input.today) return 'expired';
  const daysLeft = (Date.parse(input.expiresOn) - Date.parse(input.today)) / 86_400_000;
  return daysLeft <= accessExpiryRule.days ? 'expiring' : 'held';
}
