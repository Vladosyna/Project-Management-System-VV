// D-81: the devices of a shipment, one list for all its stores; which store gets which device is known when it is installed.
// The list is optional and may follow after the confirmation (D-80). Codes come from a scanner (one per line) or are typed;
// the QR code holds the serial number, and the factory list gives the device ID, model and MAC (D-77), later if it does not
// know the code yet. Scan one after another, then save once. The stores can be changed until the shipment is confirmed.
import { useEffect, useRef, useState } from 'react';
import { Button, CheckboxGroup, DataTable, Form, FormMessage, StatusChip, TextArea, useI18n } from '@ocs/ui';
import { QrScanner } from './qr-scanner.tsx';
import {
  checkCodes,
  setShipmentDevices,
  setShipmentStores,
  type ReadCode,
  type ShipmentRow,
  type SiteSummary,
} from '../api.ts';

const linesOf = (text: string) =>
  text
    .split('\n')
    .map((c) => c.trim())
    .filter((c) => c !== '');
type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';

export function ShipmentPacking(props: {
  shipment: ShipmentRow;
  /** Stores of the client in the country of the shipment: any of them can be in it. */
  stores: readonly SiteSummary[];
  onDone: () => void;
}) {
  const { t } = useI18n();
  const { shipment, stores } = props;
  const [chosen, setChosen] = useState<string[]>([...shipment.siteIds]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const same = chosen.length === shipment.siteIds.length && chosen.every((s) => shipment.siteIds.includes(s));
  const saveStores = async () => {
    const r = await setShipmentStores(shipment.id, chosen).catch(() => 'failed' as const);
    setOutcome(r);
    if (r === 'ok') props.onDone();
  };
  return (
    <div className="ocs-stack">
      <h3>{t('packing.title', { awb: `${shipment.carrier} ${shipment.awb}` })}</h3>
      <p>{t('packing.optional')}</p>
      <DeviceList shipment={shipment} onDone={props.onDone} />
      {shipment.confirmed ? null : (
        <Form onSubmit={saveStores}>
          <CheckboxGroup
            legend={t('shipments.stores', { n: String(chosen.length) })}
            options={stores.map((s) => ({ id: s.id, label: `${s.projectId} · ${s.name}` }))}
            value={chosen}
            onChange={setChosen}
          />
          {outcome ? (
            <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
              {t(`shipments.outcome.${outcome}`)}
            </FormMessage>
          ) : null}
          <Button type="submit" variant="secondary" disabled={same || chosen.length === 0}>
            {t('packing.saveStores')}
          </Button>
        </Form>
      )}
    </div>
  );
}

function DeviceList({ shipment, onDone }: { shipment: ShipmentRow; onDone: () => void }) {
  const { t } = useI18n();
  const [text, setText] = useState(shipment.packing.map((p) => p.code).join('\n'));
  const [read, setRead] = useState<readonly ReadCode[] | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const codes = linesOf(text);
  /** What is in the field, in upper case: the scanner asks between two renders. */
  const scanned = useRef(new Set(shipment.packing.map((p) => p.code.toUpperCase())));
  const at = new Map(shipment.packing.map((p) => [p.code.toUpperCase(), p.at]));
  const unknown = read?.filter((r) => !r.deviceId).length ?? 0;
  // The list below follows what is scanned by itself; nothing waits for it, and saving does not need it.
  useEffect(() => {
    let stale = false;
    const timer = window.setTimeout(() => {
      const now = linesOf(text);
      const looked = now.length > 0 ? checkCodes(now).catch(() => null) : Promise.resolve(null);
      void looked.then((r) => {
        if (!stale) setRead(Array.isArray(r) ? r : null);
      });
    }, 400);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [text]);
  const save = async () => {
    const r = await setShipmentDevices(shipment.id, { codes }).catch(() => 'failed' as const);
    setOutcome(r);
    if (r === 'ok') onDone();
  };
  return (
    <Form onSubmit={save}>
      <QrScanner
        count={codes.length}
        onCode={(code) => {
          const isNew = !scanned.current.has(code.toUpperCase());
          if (isNew) {
            scanned.current.add(code.toUpperCase());
            setText((before) => [before.trimEnd(), code].filter((x) => x !== '').join('\n'));
            setOutcome(null);
          }
          return isNew;
        }}
      />
      <TextArea
        id="pk-codes"
        label={t('packing.codes')}
        value={text}
        onChange={(e) => {
          setText(e.currentTarget.value);
          scanned.current = new Set(linesOf(e.currentTarget.value).map((c) => c.toUpperCase()));
          setOutcome(null);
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
            {
              key: 'store',
              label: t('packing.store'),
              render: (r) => at.get((r.sn ?? r.deviceId ?? '').toUpperCase()) ?? t('packing.storeLater'),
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
      <Button type="submit" disabled={codes.length === 0 && shipment.packing.length === 0}>
        {t('packing.save', { n: String(codes.length) })}
      </Button>
    </Form>
  );
}
