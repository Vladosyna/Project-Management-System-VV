// D-77: what a shipment holds, store by store, until it is confirmed. Codes come from a scanner (one per line) or are typed;
// the QR code holds the serial number, and the factory list gives the device ID, model and MAC. A code the list does not know
// yet is saved all the same and gets its device ID when an updated list is loaded.
import { useRef, useState } from 'react';
import { Button, DataTable, Form, FormMessage, StatusChip, TextArea, useI18n } from '@ocs/ui';
import { QrScanner } from './qr-scanner.tsx';
import { checkCodes, setShipmentDevices, type ReadCode, type ShipmentRow } from '../api.ts';

type Store = ShipmentRow['packing'][number];
const linesOf = (text: string) =>
  text
    .split('\n')
    .map((c) => c.trim())
    .filter((c) => c !== '');
type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';

export function ShipmentPacking(props: { shipment: ShipmentRow; onDone: () => void }) {
  const { t } = useI18n();
  return (
    <div className="ocs-stack">
      <h3>{t('packing.title', { awb: `${props.shipment.carrier} ${props.shipment.awb}` })}</h3>
      {props.shipment.packing.map((s) => (
        <StorePacking key={s.siteId} shipmentId={props.shipment.id} store={s} onDone={props.onDone} />
      ))}
    </div>
  );
}

function StorePacking({
  shipmentId,
  store,
  onDone,
}: {
  shipmentId: string;
  store: Store;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [text, setText] = useState(store.codes.join('\n'));
  const [read, setRead] = useState<readonly ReadCode[] | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const codes = linesOf(text);
  /** What is in the field, in upper case: the scanner asks between two renders. */
  const scanned = useRef(new Set(store.codes.map((c) => c.toUpperCase())));
  const unknown = read?.filter((r) => !r.deviceId).length ?? 0;
  const submit = async () => {
    setOutcome(null);
    if (read === null) {
      const r = await checkCodes(codes).catch(() => 'failed' as const);
      if (typeof r === 'string') setOutcome(r);
      else setRead(r);
      return;
    }
    const input = { siteId: store.siteId, codes };
    const r = await setShipmentDevices(shipmentId, input).catch(() => 'failed' as const);
    setOutcome(r);
    if (r === 'ok') onDone();
  };
  return (
    <Form onSubmit={submit}>
      <QrScanner
        onCode={(code) => {
          const isNew = !scanned.current.has(code.toUpperCase());
          if (isNew) {
            scanned.current.add(code.toUpperCase());
            setText((before) => [before.trimEnd(), code].filter((x) => x !== '').join('\n'));
            setRead(null);
          }
          return isNew;
        }}
      />
      <TextArea
        id={`pk-${store.siteId}`}
        label={t('packing.codes', { store: store.projectId })}
        value={text}
        onChange={(e) => {
          setText(e.currentTarget.value);
          scanned.current = new Set(linesOf(e.currentTarget.value).map((c) => c.toUpperCase()));
          setRead(null);
        }}
      />
      <p aria-live="polite">{t('packing.read', { n: String(codes.length) })}</p>
      {read ? (
        <DataTable
          caption={t('packing.read', { n: String(read.length) })}
          rows={read}
          rowId={(r) => r.code}
          columns={[
            { key: 'sn', label: t('packing.sn'), phone: 'title', render: (r) => r.sn ?? '—' },
            {
              key: 'deviceId',
              label: t('packing.deviceId'),
              render: (r) => r.deviceId ?? <StatusChip tone="risk">{t('packing.notLinked')}</StatusChip>,
            },
            { key: 'model', label: t('packing.model'), render: (r) => r.model ?? '—' },
            {
              key: 'mac',
              label: 'MAC',
              render: (r) => r.mac ?? <StatusChip tone="risk">{t('packing.noMac')}</StatusChip>,
            },
          ]}
        />
      ) : null}
      {unknown > 0 ? <p>{t('packing.later', { n: String(unknown) })}</p> : null}
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`packing.outcome.${outcome}`)}</FormMessage>
      ) : null}
      <div>
        <Button type="submit" disabled={codes.length === 0}>
          {t(read ? 'packing.save' : 'packing.check')}
        </Button>
      </div>
    </Form>
  );
}
