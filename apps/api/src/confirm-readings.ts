// D-83 (3): one button confirms a whole visit. Each camera is its own command, so one that a rule stops does not hold up the
// others; the answer names those with the reason.
import { DomainError, Forbidden, ValidationFailed } from '@ocs/core/kernel';
import { confirmReading } from '@ocs/core/lifecycle';
import type { Runtime } from '@ocs/core/runtime';

export async function confirmReadings(
  rt: Runtime,
  actor: Parameters<Runtime['kernel']['execute']>[1],
  siteId: string,
  readingIds: unknown,
) {
  if (!Array.isArray(readingIds) || readingIds.length === 0 || readingIds.length > 500)
    throw new ValidationFailed([{ path: 'readingIds', message: 'name the readings to confirm' }]);
  const refused: { readingId: string; message: string }[] = [];
  for (const readingId of readingIds as string[]) {
    try {
      await rt.kernel.execute(confirmReading, actor, { siteId, readingId }, 'web');
    } catch (err) {
      if (!(err instanceof DomainError) || err instanceof Forbidden) throw err;
      const issue = err instanceof ValidationFailed ? err.issues[0] : undefined;
      refused.push({ readingId, message: issue?.message ?? err.message });
    }
  }
  return { confirmed: readingIds.length - refused.length, refused };
}
