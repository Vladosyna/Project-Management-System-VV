// D-77: what a shipment holds, store by store; codes may follow after the confirmation (D-80). They come from a scanner (one per line) or are typed;
// the QR code holds the serial number, and the factory list gives the device ID, model and MAC. A code the list does not know
// yet is saved all the same and gets its device ID when an updated list is loaded. Scan one after another, then save once.
import { useEffect, useRef, useState } from 'react';
import { Button, DataTable, Form, FormMessage, SelectField, StatusChip, TextArea, useI18n } from '@ocs/ui';
import { QrScanner } from './qr-scanner.tsx';
import { checkCodes, setShipmentDevices, type ReadCode, type ShipmentRow, type SiteSummary } from '../api.ts';

type Store = ShipmentRow['packing'][number];
const linesOf = (text: string) =>
  text
    .split('\n')
    .map((c) => c.trim())
    .filter((c) => c !== '');
type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';

export function ShipmentPacking(props: {
  shipment: ShipmentRow;
  /** Stores of the same client and country that are not in the shipment: any of them can join it. */
  others: readonly SiteSummary[];
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [joining, setJoining] = useState('');
  const { packing } = props.shipment;
  const added = props.others.find((s) => s.id === joining);
  return (
    <div className="ocs-stack">
      <h3>{t('packing.title', { awb: `${props.shipment.carrier} ${props.shipment.awb}` })}</h3>
      {packing.map((s) => (
        <StorePacking
          key={s.siteId}
          shipmentId={props.shipment.id}
          store={s}
          removable={packing.length > 1 && !props.shipment.confirmed}
          onDone={props.onDone}
        />
      ))}
      {props.others.length > 0 && !props.shipment.confirmed ? (
        <>
          <SelectField
            id="pk-join"
            label={t('packing.addStore')}
            value={joining}
            options={[
              { value: '', label: '—' },
              ...props.others.map((s) => ({ value: s.id, label: `${s.projectId} · ${s.name}` })),
            ]}
            onChange={(e) => {
              setJoining(e.currentTarget.value);
            }}
          />
          <p className="ui-caption ocs-muted">{t('packing.addStoreHint')}</p>
        </>
      ) : null}
      {added ? (
        <StorePacking
          key={added.id}
          shipmentId={props.shipment.id}
          store={{ siteId: added.id, projectId: added.projectId, codes: [] }}
          removable={false}
          onDone={() => {
            setJoining('');
            props.onDone();
          }}
        />
      ) : null}
    </div>
  );
}

function StorePacking({
  shipmentId,
  store,
  removable,
  onDone,
}: {
  shipmentId: string;
  store: Store;
  removable: boolean;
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
  const save = async (list: readonly string[]) => {
    const r = await setShipmentDevices(shipmentId, { siteId: store.siteId, codes: list }).catch(
      () => 'failed' as const,
    );
    setOutcome(r);
    if (r === 'ok') onDone();
  };
  return (
    <Form onSubmit={() => save(codes)}>
      {/* Above the scan button: with several stores it must be plain whose devices are scanned. */}
      <h4>{store.projectId}</h4>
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
        id={`pk-${store.siteId}`}
        label={t('packing.codes', { store: store.projectId })}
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
          {t('packing.save', { n: String(codes.length) })}
        </Button>{' '}
        {removable ? (
          <Button variant="secondary" onClick={() => void save([])}>
            {t('packing.removeStore', { store: store.projectId })}
          </Button>
        ) : null}
      </div>
    </Form>
  );
}
