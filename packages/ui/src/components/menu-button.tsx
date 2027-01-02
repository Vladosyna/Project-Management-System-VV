// One button for a few choices of the same kind (e.g. the ways to export a list). Closes on a choice, Escape or leaving it.
import { useEffect, useRef, type ReactNode } from 'react';

export function MenuButton(props: { label: string; children: ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (box.current) box.current.open = false;
  };
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Node && !box.current?.contains(e.target)) close();
    };
    document.addEventListener('pointerdown', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
    };
  }, []);
  return (
    <details
      ref={box}
      className="ocs-menu"
      onBlur={(e) => {
        if (e.relatedTarget !== null && !e.currentTarget.contains(e.relatedTarget)) close();
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        close();
        box.current?.querySelector('summary')?.focus();
      }}
    >
      <summary className="ocs-button ocs-button--secondary ocs-button--sm">{props.label}</summary>
      <div className="ocs-menu__list" onClick={close}>
        {props.children}
      </div>
    </details>
  );
}
