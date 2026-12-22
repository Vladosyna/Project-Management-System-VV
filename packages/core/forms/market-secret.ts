// Secrets of the market link (MI-5): random, shown or sent once, stored only as a SHA-256 hash.
import { createHash, randomBytes, randomInt } from 'node:crypto';

export const hashSecret = (secret: string) => createHash('sha256').update(secret).digest('hex');
export const newSecret = () => randomBytes(32).toString('base64url');
/** Six digits for a person to type. */
export const newCode = () => String(randomInt(1_000_000)).padStart(6, '0');
/** Hashed with its row's id, so equal codes never look alike. */
export const hashCode = (codeId: string, code: string) => hashSecret(`${codeId}:${code}`);
