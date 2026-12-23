// A form behind its button (D-69): a card shows what is recorded, and a form only when somebody asks for it.
import { useState, type ReactNode } from 'react';
import { Button, SidePanel } from '@ocs/ui';

/** `children` gets `close`, to be called once the record is saved. */
export function FormButton(props: { label: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
  };
  return (
    <div className="ocs-form-button">
      <Button
        size="sm"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {props.label}
      </Button>
      {open ? (
        <SidePanel title={props.label} onClose={close}>
          {props.children(close)}
        </SidePanel>
      ) : null}
    </div>
  );
}
