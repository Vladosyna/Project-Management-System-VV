// D-69: one shipment beside the list (E14). What is known about it, its devices (D-81), and the next step: a person
// confirms a proposed one (an AI agent cannot), then records the day it arrived (R2 then clears).
import { useState } from 'react';
import { Button, SidePanel, StatusChip, TextField, useI18n } from '@ocs/ui';
import { confirmShipment, confirmShipmentArrival, type ShipmentRow, type SiteSummary } from '../api.ts';
import { dayLabel } from '../dates.ts';
import { lacksCode } from '../shipment-views.ts';
import { ShipmentPacking } from './shipment-packing.tsx';

export type ShipmentOutcome = 'ok' | 'forbidden' | 'invalid' | 'failed';
export type RunShipment = (write: () => Promise<ShipmentOutcome>) => Promise<ShipmentOutcome>;
const TONE = {
  planned: 'wait',
  in_transit: 'progress',
  customs_hold: 'breach',
  delivered: 'ok',
  returned: 'risk',
  lost: 'breach',
} as const;

export function ShipmentStatus({ row }: { row: ShipmentRow }) {
  const { t } = useI18n();
  return <StatusChip tone={TONE[row.status]}>{t(`shipments.status.${row.status}`)}</StatusChip>;
}

/** Said, never a blocker (D-80). */
export function CodeNotes({ row }: { row: ShipmentRow }) {
  const { t } = useI18n();
  return (
    <>
      {lacksCode(row) ? <span className="ocs-muted">{t('packing.noCode')}</span> : null}
      {row.notLinked > 0 ? (
        <StatusChip tone="risk">{t('packing.idMissing', { n: String(row.notLinked) })}</StatusChip>
      ) : null}
      {row.withoutMac > 0 ? (
        <StatusChip tone="risk">{t('packing.macMissing', { n: String(row.withoutMac) })}</StatusChip>
      ) : null}
    </>
  );
}

export function ShipmentPanel(props: {
  row: ShipmentRow;
  /** Stores of the client in the country of the shipment: any of them can be in it. */
  stores: readonly SiteSummary[];
  run: RunShipment;
  onChanged: () => void;
  onClose: () => void;
}) {
  const { t, language } = useI18n();
  const { row } = props;
  /** The declared value of a proposal that came without it, given with the confirmation. */
  const [declared, setDeclared] = useState({ amount: '', currency: 'EUR' });
  const day = (date: string) => dayLabel(date, language);
  const facts = [
    [
      'eta',
      row.deliveredOn
        ? t('shipments.deliveredOn', { date: day(row.deliveredOn) })
        : row.eta
          ? day(row.eta)
          : '—',
    ],
    ['stores', row.stores.join(', ')],
    ['consignee', row.consignee],
    ['declared', row.declared ? `${row.declared.amount} ${row.declared.currency}` : '—'],
  ] as const;
  const confirm = () =>
    props.run(() =>
      confirmShipment(row.id, row.declared ? undefined : { ...declared, amount: declared.amount.trim() }),
    );
  return (
    <SidePanel
      title={`${row.carrier} ${row.awb}`}
      meta={
        <>
          <ShipmentStatus row={row} />
          {t(`shipments.purpose.${row.purpose}`)}
        </>
      }
      onClose={props.onClose}
      footer={
        !row.confirmed ? (
          <Button
            variant="primary"
            disabled={!row.declared && !declared.amount.trim()}
            onClick={() => void confirm()}
          >
            {row.proposedVia === 'ai' ? t('shipments.confirmAi') : t('shipments.confirm')}
          </Button>
        ) : row.deliveredOn === null ? (
          <Button
            onClick={() =>
              void props.run(() => confirmShipmentArrival(row.id, new Date().toISOString().slice(0, 10)))
            }
          >
            {t('shipments.arrivedToday')}
          </Button>
        ) : null
      }
    >
      <ul className="ocs-facts ui-table">
        {facts.map(([key, text]) => (
          <li key={key}>
            <span className="ocs-muted">{t(`shipments.col.${key}`)}</span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
      {row.customsIssue ? <p>{row.customsIssue}</p> : null}
      {row.trackedAt ? (
        <p className="ui-caption ocs-muted">
          {t('shipments.tracked', {
            at: `${day(row.trackedAt.slice(0, 10))} ${row.trackedAt.slice(11, 16)}`,
          })}
        </p>
      ) : null}
      {!row.confirmed && !row.declared ? (
        <div className="ocs-form">
          <TextField
            id="sh-declared"
            label={t('shipments.amount')}
            value={declared.amount}
            onChange={(e) => {
              setDeclared({ ...declared, amount: e.currentTarget.value });
            }}
          />
          <TextField
            id="sh-declared-currency"
            label={t('shipments.currency')}
            maxLength={3}
            value={declared.currency}
            onChange={(e) => {
              setDeclared({ ...declared, currency: e.currentTarget.value.toUpperCase() });
            }}
          />
        </div>
      ) : null}
      <CodeNotes row={row} />
      {!row.confirmed || lacksCode(row) ? (
        <ShipmentPacking shipment={row} stores={props.stores} onDone={props.onChanged} />
      ) : row.packing.length > 0 ? (
        <div>
          <h3>{t('shipments.devices', { n: String(row.devices) })}</h3>
          <ul className="ocs-facts ui-table">
            {row.packing.map((p) => (
              <li key={p.code}>
                <span className="ui-code">{p.code}</span>
                <span className="ocs-muted">{p.at ?? t('packing.storeLater')}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </SidePanel>
  );
}
