// /shipments — E14 (D-34 N3), on the design system (D-69): every shipment in one table, the chosen one in a panel beside
// it with its facts, devices and next step. A new shipment and the factory list open in the same panel. Carrier tracking
// updates status and ETA on its own (E14 AC2). Internal only. Every string is an i18n key.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import {
  Button,
  DataTable,
  FilterBar,
  FormMessage,
  LoadFailed,
  PageHeader,
  SidePanel,
  useI18n,
} from '@ocs/ui';
import {
  loadPortfolio,
  loadShipments,
  type ClientSummary,
  type ShipmentRow,
  type SiteSummary,
} from '../api.ts';
import { countryName } from '../dates.ts';
import { COMMERCIAL_TABS, SectionTabs } from '../section-tabs.tsx';
import { inShipmentView, SHIPMENT_VIEWS, shipmentViewOf } from '../shipment-views.ts';
import { useAddress } from '../use-address.ts';
import { FactoryList } from './factory-list.tsx';
import { useShipmentColumns } from './shipment-columns.tsx';
import { NewShipment } from './shipment-new.tsx';
import { ShipmentPanel, type RunShipment, type ShipmentOutcome } from './shipment-panel.tsx';

export function ShipmentsPage() {
  const { t, language } = useI18n();
  const [rows, setRows] = useState<ShipmentRow[] | 'forbidden' | null>(null);
  const [sites, setSites] = useState<SiteSummary[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [outcome, setOutcome] = useState<ShipmentOutcome | null>(null);
  const [reload, setReload] = useState(0);
  const [failed, setFailed] = useState(false);
  const [side, setSide] = useState<'new' | 'factory' | null>(null);
  const address = useAddress();
  const chosen = address.get('shipment');
  const view = shipmentViewOf(address.get('view'));
  const [client, country] = [address.get('client'), address.get('country')];
  const close = () => {
    setSide(null);
  };
  const columns = useShipmentColumns(close);
  const again = () => {
    setReload((n) => n + 1);
  };
  useEffect(() => {
    Promise.all([loadShipments(), loadPortfolio()]).then(
      ([r, p]) => {
        setRows(r ?? 'forbidden');
        setSites(p.sites);
        setClients(p.clients);
        setFailed(false);
      },
      () => {
        setFailed(true);
      },
    );
  }, [reload]);
  const run: RunShipment = async (write) => {
    setOutcome(null);
    const r = await write().catch(() => 'failed' as const);
    setOutcome(r);
    if (r === 'ok') again();
    return r;
  };
  const open = (next: 'new' | 'factory') => () => {
    setOutcome(null);
    setSide(next);
  };

  const all = Array.isArray(rows) ? rows : [];
  const filtered = all.filter(
    (r) => (!client || r.clientCode === client) && (!country || r.countryCode === country),
  );
  const shown = filtered.filter((r) => inShipmentView(r, view));
  const current = side ? undefined : all.find((r) => r.id === chosen);
  const options = (of: (r: ShipmentRow) => string, label: (value: string) => string) =>
    [...new Set(all.map(of))].sort().map((value) => ({ value, label: label(value) }));
  const panel = side !== null || current !== undefined;
  return (
    <>
      <PageHeader
        eyebrow={`/ ${t('shipments.title')}`}
        title={t('shipments.title')}
        {...(Array.isArray(rows) ? { count: filtered.filter((r) => inShipmentView(r, 'open')).length } : {})}
        actions={
          rows === 'forbidden' ? null : (
            <>
              <Button onClick={open('factory')}>{t('factoryList.title')}</Button>
              <Button variant="primary" onClick={open('new')}>
                {t('shipments.new')}
              </Button>
            </>
          )
        }
      />
      <SectionTabs tabs={COMMERCIAL_TABS} section="commercial" />
      {failed ? <LoadFailed onRetry={again} /> : null}
      {rows === null && !failed ? <p>{t('common.loading')}</p> : null}
      {rows === 'forbidden' ? <p>{t('shipments.noAccess')}</p> : null}
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
          {t(`shipments.outcome.${outcome}`)}
        </FormMessage>
      ) : null}
      {Array.isArray(rows) ? (
        <>
          <nav className="ocs-tabs" aria-label={t('shipments.views')}>
            {SHIPMENT_VIEWS.map((v) => (
              <Link
                key={v}
                to="/shipments"
                search={(prev: Record<string, unknown>) =>
                  ({ ...prev, view: v === 'open' ? undefined : v }) as never
                }
                activeOptions={{ includeSearch: true, explicitUndefined: true }}
                aria-current={v === view ? 'page' : undefined}
              >
                {t(`shipments.view.${v}`)}{' '}
                <span className="ocs-tabs__count">{filtered.filter((r) => inShipmentView(r, v)).length}</span>
              </Link>
            ))}
          </nav>
          <FilterBar
            value={{ client, country }}
            onChange={address.set}
            filters={[
              {
                key: 'client',
                label: t('installationCosts.client'),
                options: options(
                  (r) => r.clientCode,
                  (x) => x,
                ),
              },
              {
                key: 'country',
                label: t('shipments.col.to'),
                options: options(
                  (r) => r.countryCode,
                  (x) => countryName(x, language),
                ),
              },
            ]}
          />
        </>
      ) : null}
      <div className={panel ? 'ocs-split ocs-split--panel' : undefined}>
        <div>
          {Array.isArray(rows) && shown.length === 0 ? (
            <p>{t(all.length === 0 ? 'shipments.none' : 'shipments.noneHere')}</p>
          ) : null}
          {shown.length > 0 ? (
            <DataTable
              caption={t('shipments.title')}
              columns={panel ? columns.filter((c) => c.key !== 'client' && c.key !== 'consignee') : columns}
              rows={shown}
              rowId={(r) => r.id}
              currentId={current?.id}
              onOpen={(r) => {
                setSide(null);
                address.open({ shipment: r.id });
              }}
            />
          ) : null}
        </div>
        {side === 'new' ? (
          <NewShipment clients={clients} sites={sites} run={run} onSaved={close} onClose={close} />
        ) : null}
        {side === 'factory' ? (
          <SidePanel title={t('factoryList.title')} onClose={close}>
            <FactoryList />
          </SidePanel>
        ) : null}
        {current ? (
          <ShipmentPanel
            key={current.id}
            row={current}
            run={run}
            stores={sites.filter(
              (s) =>
                current.siteIds.includes(s.id) ||
                (s.countryCode === current.countryCode &&
                  s.status !== 'closed' &&
                  clients.find((c) => c.id === s.clientId)?.shortCode === current.clientCode),
            )}
            onChanged={again}
            onClose={() => {
              address.set({ shipment: '' });
            }}
          />
        ) : null}
      </div>
    </>
  );
}
