// D-77: what a shipment holds, store by store, until it is confirmed. Codes come from a scanner (one per line) or are typed;
// they are looked up in the factory list first, and those it does not know are shown before anything is saved.
import { useState } from 'react';
import { Button, DataTable, Form, FormMessage, StatusChip, TextArea, useI18n } from '@ocs/ui';
import { checkCodes, setShipmentDevices, type ReadCode, type ShipmentRow } from '../api.ts';

type Store = ShipmentRow['packing'][number];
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
  const [text, setText] = useState(store.sns.join('\n'));
  const [read, setRead] = useState<readonly ReadCode[] | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const codes = text
    .split('\n')
    .map((c) => c.trim())
    .filter((c) => c !== '');
  const unknown = read?.filter((r) => !r.known).length ?? 0;
  const submit = async () => {
    setOutcome(null);
    if (read === null) {
      const r = await checkCodes(codes).catch(() => 'failed' as const);
      if (typeof r === 'string') setOutcome(r);
      else setRead(r);
      return;
    }
    const input = { siteId: store.siteId, codes, ...(unknown > 0 ? { unknownAreSerials: true } : {}) };
    const r = await setShipmentDevices(shipmentId, input).catch(() => 'failed' as const);
    setOutcome(r);
    if (r === 'ok') onDone();
  };
  return (
    <Form onSubmit={submit}>
      <TextArea
        id={`pk-${store.siteId}`}
        label={t('packing.codes', { store: store.projectId })}
        value={text}
        onChange={(e) => {
          setText(e.currentTarget.value);
          setRead(null);
          setAccepted(false);
        }}
      />
      {read ? (
        <DataTable
          caption={t('packing.read', { n: String(read.length) })}
          rows={read}
          rowId={(r) => r.sn}
          columns={[
            { key: 'sn', label: t('packing.sn'), phone: 'title', render: (r) => r.sn },
            { key: 'model', label: t('packing.model'), render: (r) => r.model ?? '—' },
            {
              key: 'mac',
              label: 'MAC',
              render: (r) => r.mac ?? <StatusChip tone="risk">{t('packing.noMac')}</StatusChip>,
            },
            {
              key: 'known',
              label: t('packing.list'),
              render: (r) => (
                <StatusChip tone={r.known ? 'ok' : 'breach'}>
                  {t(r.known ? 'packing.known' : 'packing.unknown')}
                </StatusChip>
              ),
            },
          ]}
        />
      ) : null}
      {unknown > 0 ? (
        <label>
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => {
              setAccepted(e.currentTarget.checked);
            }}
          />{' '}
          {t('packing.accept', { n: String(unknown) })}
        </label>
      ) : null}
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`packing.outcome.${outcome}`)}</FormMessage>
      ) : null}
      <div>
        <Button type="submit" disabled={codes.length === 0 || (unknown > 0 && !accepted)}>
          {t(read ? 'packing.save' : 'packing.check')}
        </Button>
      </div>
    </Form>
  );
}
