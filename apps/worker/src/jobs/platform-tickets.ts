// Platform ticket job (E6 AC7, D-65): one complete read of the ticket centre → one core command as the system actor.
// A failed read changes no ticket; the failure is recorded so the screen says how old the tickets are. Read only:
// nothing is written to the ticket centre here. Logs carry counts, never ticket content.
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { recordSyncFailure, syncTickets } from '@ocs/core/tickets';
import { TicketCenterError, type PlatformTickets } from '../adapters/platform-tickets/index.ts';

export type PlatformTicketsRun =
  { readonly read: number; readonly added: number; readonly changed: number } | { readonly failed: string };

export async function runPlatformTicketsJob(
  kernel: Pick<Kernel, 'execute'>,
  center: PlatformTickets,
): Promise<PlatformTicketsRun> {
  const actor = systemActor('platform-tickets');
  try {
    const tickets = await center.allTickets();
    const r = await kernel.execute(syncTickets, actor, { center: 'eu', tickets }, 'system');
    return { read: tickets.length, added: r.added.length, changed: r.changed.length };
  } catch (err) {
    const failed = err instanceof TicketCenterError ? err.message : 'the tickets could not be saved';
    await kernel.execute(recordSyncFailure, actor, { center: 'eu', error: failed }, 'system');
    return { failed };
  }
}
