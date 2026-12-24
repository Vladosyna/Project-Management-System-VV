// D-97: does DingTalk hold the same file as OCS? Reads the file back and compares its hash with the card in OCS.
// Only "same" lets OCS drop its own copy later. An error (no right to read, network) is thrown, never an answer:
// a copy must not be dropped because DingTalk could not be asked.
import { createHash } from 'node:crypto';
import type { DingtalkDrive } from './port.ts';

export type ReadBack =
  /** The version OCS put there, byte for byte. */
  | { readonly state: 'same'; readonly sha256: string }
  /** Someone put another version there; it is in DingTalk as `version`. */
  | { readonly state: 'changed'; readonly version: string }
  /** The version OCS put there came back with other bytes. */
  | { readonly state: 'damaged' }
  /** DingTalk no longer has the file in this space. */
  | { readonly state: 'gone' };

export async function readBack(
  drive: Pick<DingtalkDrive, 'state' | 'download'>,
  dentryId: string,
  expected: { readonly version: string; readonly sha256: string; readonly sizeBytes: number },
): Promise<ReadBack> {
  const now = await drive.state(dentryId);
  if (!now) return { state: 'gone' };
  if (now.version !== expected.version) return { state: 'changed', version: now.version };
  if (now.size !== expected.sizeBytes) return { state: 'damaged' };
  const data = await drive.download(dentryId, now.version, expected.sizeBytes);
  const sha256 = createHash('sha256').update(data).digest('hex');
  return sha256 === expected.sha256 ? { state: 'same', sha256 } : { state: 'damaged' };
}
