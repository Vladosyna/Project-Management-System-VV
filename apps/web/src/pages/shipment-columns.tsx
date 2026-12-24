// The columns of the Shipments list (D-69); the panel beside it has the rest.
import { Link } from '@tanstack/react-router';
import { useI18n, type Column } from '@ocs/ui';
import type { ShipmentRow } from '../api.ts';
import { countryName, dayLabel } from '../dates.ts';
import { CodeNotes, ShipmentStatus } from './shipment-panel.tsx';

export function useShipmentColumns(onOpen: () => void): Column<ShipmentRow>[] {
  const { t, language } = useI18n();
  return [
    {
      key: 'awb',
      label: t('shipments.col.awb'),
      phone: 'title',
      sortValue: (r) => r.awb,
      render: (r) => (
        <Link
          className="ui-code"
          to="/shipments"
          search={(prev: Record<string, unknown>) => ({ ...prev, shipment: r.id }) as never}
          onClick={onOpen}
        >
          {r.carrier} {r.awb}
        </Link>
      ),
    },
    {
      key: 'to',
      label: t('shipments.col.to'),
      sortValue: (r) => r.countryCode,
      render: (r) => countryName(r.countryCode, language),
    },
    {
      key: 'status',
      label: t('shipments.col.status'),
      sortValue: (r) => r.status,
      filter: (r) => t(`shipments.status.${r.status}`),
      render: (r) => <ShipmentStatus row={r} />,
    },
    {
      key: 'eta',
      label: t('shipments.col.eta'),
      sortValue: (r) => r.deliveredOn ?? r.eta ?? '9',
      render: (r) => {
        const date = r.deliveredOn ?? r.eta;
        return date ? dayLabel(date, language) : '—';
      },
    },
    {
      key: 'inside',
      label: t('shipments.col.inside'),
      sortValue: (r) => r.devices,
      filter: false,
      render: (r) => (
        <>
          {t('shipments.inside', { devices: String(r.devices), stores: String(r.siteIds.length) })}
          <div>
            <CodeNotes row={r} />
          </div>
        </>
      ),
    },
    { key: 'client', label: t('installationCosts.client'), render: (r) => r.clientCode },
    { key: 'consignee', label: t('shipments.col.consignee'), render: (r) => r.consignee },
  ];
}
