// A page that opens with its list; its form waits in the panel beside it (D-69).
import type { ReactNode } from 'react';
import { SidePanel } from '@ocs/ui';

export function WithPanel(props: {
  open: boolean;
  title: string;
  onClose: () => void;
  panel: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={props.open ? 'ocs-split ocs-split--panel' : undefined}>
      <div className="ocs-stack">{props.children}</div>
      {props.open ? (
        <SidePanel title={props.title} onClose={props.onClose}>
          {props.panel}
        </SidePanel>
      ) : null}
    </div>
  );
}
