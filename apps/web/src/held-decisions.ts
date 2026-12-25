// Undo for decisions (D-69): an accept or a reject is held a few seconds before it is sent, so Undo is real: nothing was
// recorded yet. The next decision, leaving the screen or closing the tab sends what is held at once. Each proposal goes
// on its own, with its own audit event (D-69 (5)). The records to confirm are held the same way.
import { useCallback, useEffect, useRef, useState } from 'react';

const HOLD_MS = 6000;
export interface Held<D> {
  readonly ids: readonly string[];
  readonly decision: D;
}

export function useHeldDecisions<D, O extends string>(
  sendOne: (id: string, decision: D) => Promise<O | 'ok'>,
  /** `more`: another decision is held already. */
  onSent: (failed: ReadonlyMap<string, O | 'failed'>, more: boolean) => void,
) {
  const [held, setHeld] = useState<Held<D> | null>(null);
  const waiting = useRef<Held<D> | null>(null);
  const sent = useRef(onSent);
  const one = useRef(sendOne);
  const isHeld = useCallback(() => waiting.current !== null, []);
  useEffect(() => {
    sent.current = onSent;
    one.current = sendOne;
  });
  const flush = useCallback(
    async (closing = false) => {
      const h = waiting.current;
      if (!h) return;
      waiting.current = null;
      setHeld(null);
      const failed = new Map<string, O | 'failed'>();
      const send = async (id: string) => {
        const r = await one.current(id, h.decision).catch(() => 'failed' as const);
        if (r !== 'ok') failed.set(id, r);
      };
      // One after another; a closing tab gives no time for that, so then all leave at once.
      if (closing) await Promise.all(h.ids.map(send));
      else for (const id of h.ids) await send(id);
      sent.current(failed, isHeld());
    },
    [isHeld],
  );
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
    (h: Held<D>) => {
      void flush();
      waiting.current = h;
      setHeld(h);
    },
    [flush],
  );
  /** Gives back what was held; null when it was sent already. */
  const undo = useCallback((): Held<D> | null => {
    const h = waiting.current;
    waiting.current = null;
    setHeld(null);
    return h;
  }, []);
  return { held, hold, undo };
}
