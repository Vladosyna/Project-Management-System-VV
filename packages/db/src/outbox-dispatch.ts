// Outbox dispatcher (02-architecture: command → audit → outbox → integrations). Takes pending events that have a
// handler, oldest first, and runs each handler once. Rows are claimed with FOR UPDATE SKIP LOCKED inside one
// transaction as the system actor, so several worker instances never take the same event. A failing handler is
// retried with backoff; after `maxAttempts` the event is `dead` and stays for an operator (never deleted).
// Only the error's message (cut short) is stored — never the payload, tokens or a response body.
import { and, asc, eq, inArray, lte } from 'drizzle-orm';
import { inActorTransaction, type DbActor } from './actor-context.ts';
import type { Db } from './client.ts';
import { outbox } from './schema.ts';

export interface OutboxEvent {
  readonly id: string;
  readonly eventType: string;
  readonly payload: unknown;
  readonly clientId: string | null;
  readonly attempts: number;
}

export type OutboxHandler = (event: OutboxEvent) => Promise<void>;

export interface DispatchResult {
  readonly done: number;
  readonly retried: number;
  readonly dead: number;
}

const ERROR_MAX = 200;

export async function dispatchOutbox(
  db: Db,
  system: DbActor,
  handlers: Readonly<Record<string, OutboxHandler>>,
  options: {
    batch?: number;
    maxAttempts?: number;
    now?: () => Date;
    backoffMs?: (attempt: number) => number;
  } = {},
): Promise<DispatchResult> {
  if (system.kind !== 'system') throw new Error('the outbox is dispatched by the system actor only');
  const types = Object.keys(handlers);
  if (types.length === 0) return { done: 0, retried: 0, dead: 0 };
  const batch = options.batch ?? 50;
  const maxAttempts = options.maxAttempts ?? 5;
  const now = options.now ?? (() => new Date());
  const backoff = options.backoffMs ?? ((attempt: number) => 60_000 * 2 ** (attempt - 1));

  return inActorTransaction(db, system, async (tx) => {
    const at = now();
    const claimed = await tx
      .select()
      .from(outbox)
      .where(and(eq(outbox.status, 'pending'), lte(outbox.availableAt, at), inArray(outbox.eventType, types)))
      .orderBy(asc(outbox.createdAt))
      .limit(batch)
      .for('update', { skipLocked: true });

    let done = 0;
    let retried = 0;
    let dead = 0;
    for (const row of claimed) {
      const handler = handlers[row.eventType];
      if (!handler) continue;
      try {
        await handler({
          id: row.id,
          eventType: row.eventType,
          payload: row.payload,
          clientId: row.clientId,
          attempts: row.attempts,
        });
        await tx.update(outbox).set({ status: 'done', lastError: null }).where(eq(outbox.id, row.id));
        done++;
      } catch (error) {
        const attempts = row.attempts + 1;
        const message = (error instanceof Error ? error.message : 'handler failed').slice(0, ERROR_MAX);
        const isDead = attempts >= maxAttempts;
        await tx
          .update(outbox)
          .set({
            attempts,
            lastError: message,
            status: isDead ? 'dead' : 'pending',
            availableAt: new Date(at.getTime() + backoff(attempts)),
          })
          .where(eq(outbox.id, row.id));
        if (isDead) dead++;
        else retried++;
      }
    }
    return { done, retried, dead };
  });
}
