// R43 — what changed on a store's form since a moment, and which earlier decision it touches (recheck.config.ts). It
// compares the answer valid at that moment with the current one: a value changed and changed back is no change.
import { recheckTopics } from './recheck.config.ts';
import { answerHistory, firstSubmissions, submittedRequests, type Tx } from './repository.ts';

export type RecheckTopic = keyof typeof recheckTopics | 'readiness';
type Answer = Awaited<ReturnType<typeof answerHistory>>[number];

export function topicOf(field: Pick<Answer, 'key' | 'type' | 'dueOffset'>): RecheckTopic | null {
  if (field.type === 'checklist_item')
    return field.dueOffset === 'd_minus_20' || field.dueOffset === 'd_minus_2' ? 'readiness' : null;
  for (const [topic, keys] of Object.entries(recheckTopics))
    if ((keys as readonly string[]).includes(field.key)) return topic as RecheckTopic;
  return null;
}

/** The answers with a topic that differ from those valid at `at`. */
export function changedSince(history: readonly Answer[], at: Date) {
  const text = (a: Answer | undefined) => JSON.stringify(a?.value ?? null);
  return [...new Set(history.map((a) => a.key))].flatMap((key) => {
    const mine = history.filter((a) => a.key === key);
    const then = mine.find((a) => a.answeredAt <= at && (a.supersededAt === null || a.supersededAt > at));
    const now = mine.find((a) => a.supersededAt === null);
    const topic = mine[0] ? topicOf(mine[0]) : null;
    return now && topic && text(then) !== text(now) ? [{ key, labelEn: now.labelEn, topic }] : [];
  });
}

/** Every submitted form, with what changed since Vionvision accepted it (before that: since its first submission). */
export async function submittedForms(tx: Tx, requestId?: string) {
  const requests = await submittedRequests(tx, requestId);
  const ids = requests.map((r) => r.id);
  const history = await answerHistory(tx, ids);
  const first = await firstSubmissions(tx, ids);
  return requests.map((r) => {
    const mine = history.filter((a) => a.requestId === r.id);
    const since = r.reviewedAt ?? first.get(r.id);
    return {
      requestId: r.id,
      siteId: r.siteId,
      revision: r.currentRevision,
      /** Waits for a review; a returned form is with the market. */
      waiting: r.status === 'submitted' || r.status === 'changed_review_needed',
      changed: since ? changedSince(mine, since) : [],
      changedAfter: (at: Date) => changedSince(mine, at),
    };
  });
}
