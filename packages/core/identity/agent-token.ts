// D-61: personal agent tokens (tier C). 256 random bits behind a fixed prefix, shown once; only the SHA-256 hash
// is stored, plus the last characters as a hint the person recognises in the list.
import { createHash, randomBytes } from 'node:crypto';

export const AGENT_TOKEN_PREFIX = 'ocs_pat_';

export function newAgentToken(): { token: string; tokenHash: string; hint: string } {
  const token = AGENT_TOKEN_PREFIX + randomBytes(32).toString('base64url');
  return { token, tokenHash: hashAgentToken(token), hint: token.slice(-4) };
}

export function hashAgentToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export const isAgentToken = (token: string): boolean => token.startsWith(AGENT_TOKEN_PREFIX);
