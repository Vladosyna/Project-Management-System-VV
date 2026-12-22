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
  const flush = useCallback(async () => {
    const h = waiting.current;
    if (!h) return;
    waiting.current = null;
    setHeld(null);
    const failed = new Map<string, DecisionOutcome>();
    for (const id of h.ids) {
      const r = await decideAiProposal(id, h.decision).catch(() => 'failed' as const);
      if (r !== 'ok') failed.set(id, r);
    }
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
    const now = () => void flush();
    window.addEventListener('pagehide', now);
    return () => {
      window.removeEventListener('pagehide', now);
      now();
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
