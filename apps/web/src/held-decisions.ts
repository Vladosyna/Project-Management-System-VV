// Undo for decisions (D-69): an accept or a reject is held a few seconds before it is sent, so Undo is real: nothing was
// recorded yet. The next decision, leaving the screen or closing the tab sends what is held at once. Each proposal goes
// on its own, with its own audit event (D-69 (5)).
import { useCallback, useEffect, useRef, useState } from 'react';
import { decideAiProposal } from './api.ts';
import type { Decision, DecisionOutcome } from './pages/decision-card.tsx';

const HOLD_MS = 6000;
export interface Held {
  readonly ids: readonly string[];
  readonly decision: Decision;
}

export function useHeldDecisions(onSent: (failed: ReadonlyMap<string, DecisionOutcome>) => void) {
  const [held, setHeld] = useState<Held | null>(null);
  const waiting = useRef<Held | null>(null);
  const sent = useRef(onSent);
  useEffect(() => {
    sent.current = onSent;
  });
  const flush = useCallback(async (closing = false) => {
    const h = waiting.current;
    if (!h) return;
    waiting.current = null;
    setHeld(null);
    const failed = new Map<string, DecisionOutcome>();
    const send = async (id: string) => {
      const r = await decideAiProposal(id, h.decision).catch(() => 'failed' as const);
      if (r !== 'ok') failed.set(id, r);
    };
    // One after another; a closing tab gives no time for that, so then all leave at once.
    if (closing) await Promise.all(h.ids.map(send));
    else for (const id of h.ids) await send(id);
    sent.current(failed);
  }, []);
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => void flush(), HOLD_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [held, flush]);
  useEffect(() => {
    const closing = () => void flush(true);
    window.addEventListener('pagehide', closing);
    return () => {
      window.removeEventListener('pagehide', closing);
      void flush();
    };
  }, [flush]);
  const hold = useCallback(
    (h: Held) => {
      void flush();
      waiting.current = h;
      setHeld(h);
    },
    [flush],
  );
  /** Gives back what was held; null when it was sent already. */
  const undo = useCallback((): Held | null => {
    const h = waiting.current;
    waiting.current = null;
    setHeld(null);
    return h;
  }, []);
  return { held, hold, undo };
}
