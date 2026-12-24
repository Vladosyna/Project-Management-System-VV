// /device-check — E4 AC3: every device on which the list in OCS, the platform and the arrived shipments do not agree.
import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Card, DataTable, LoadFailed, PageHeader, SelectField, useI18n } from '@ocs/ui';
import { loadDeviceCheck, type DeviceCheck } from '../api.ts';
import { COMMERCIAL_TABS, SectionTabs } from '../section-tabs.tsx';

export function DeviceCheckPage() {
  const { t } = useI18n();
  const [data, setData] = useState<DeviceCheck | 'failed' | 'forbidden' | null>(null);
  const [clientCode, setClientCode] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    const show = (d: DeviceCheck | 'failed' | 'forbidden') => {
      if (current) setData(d);
    };
    setData(null);
    loadDeviceCheck().then(
      (d) => {
        show(d ?? 'forbidden');
      },
      () => {
        show('failed');
      },
    );
    return () => {
      current = false;
    };
  }, [version]);
  const loaded = data !== null && typeof data === 'object' ? data : null;
  const clients = [
    ...new Set([...(loaded?.stores ?? []), ...(loaded?.waiting ?? [])].map((s) => s.clientCode)),
  ].sort();
  const stores = loaded?.stores.filter((s) => clientCode === '' || s.clientCode === clientCode) ?? [];
  const waiting = new Map<string, string[]>();
  for (const w of loaded?.waiting ?? [])
    if (clientCode === '' || w.clientCode === clientCode)
      waiting.set(w.awb, [...(waiting.get(w.awb) ?? []), w.code]);

  return (
    <>
      <PageHeader eyebrow={`/ ${t('nav.commercial')}`} title={t('deviceCheck.title')} />
      <SectionTabs tabs={COMMERCIAL_TABS} section="commercial" />
      <Card>
        <p>{t('deviceCheck.intro')}</p>
        {data === null ? <p>{t('common.loading')}</p> : null}
        {data === 'forbidden' ? <p>{t('deviceCheck.noAccess')}</p> : null}
        {data === 'failed' ? (
          <LoadFailed
            onRetry={() => {
              setVersion((v) => v + 1);
            }}
          />
        ) : null}
        {loaded ? (
          <p className="ui-caption ocs-muted">
            {t('deviceCheck.checked', {
              stores: String(loaded.checked),
              linked: String(loaded.withPlatform),
            })}
          </p>
        ) : null}
        {clients.length > 1 ? (
          <SelectField
            id="device-check-client"
            label={t('deviceCheck.client')}
            value={clientCode}
            options={[
              { value: '', label: t('deviceCheck.all') },
              ...clients.map((c) => ({ value: c, label: c })),
            ]}
            onChange={(e) => {
              setClientCode(e.currentTarget.value);
            }}
          />
        ) : null}
        {loaded && stores.length === 0 && waiting.size === 0 ? <p>{t('deviceCheck.none')}</p> : null}
        {stores.length > 0 ? (
          <DataTable
            caption={t('deviceCheck.title')}
            rows={stores.flatMap((s) => s.findings.map((f) => ({ ...f, store: s })))}
            rowId={(f) => `${f.store.siteId}:${f.kind}:${f.code}`}
            columns={[
              {
                key: 'store',
                label: t('deviceCheck.store'),
                phone: 'title',
                sortValue: (f) => f.store.projectId,
                render: (f) => (
                  <>
                    <Link to="/sites/$siteId/$tab" params={{ siteId: f.store.siteId, tab: 'technical' }}>
                      {f.store.projectId}
                    </Link>
                    <div className="ocs-muted">{f.store.name}</div>
                  </>
                ),
              },
              { key: 'code', label: t('deviceCheck.code'), sortValue: (f) => f.code, render: (f) => f.code },
              {
                key: 'model',
                label: t('deviceCheck.model'),
                sortValue: (f) => f.model ?? '',
                render: (f) => f.model ?? '—',
              },
              {
                key: 'what',
                label: t('deviceCheck.what'),
                wrap: true,
                sortValue: (f) => f.kind,
                render: (f) =>
                  t(`deviceCheck.kind.${f.kind}`, { awb: f.awb ?? '', store: f.otherStore ?? '' }),
              },
              {
                key: 'do',
                label: t('deviceCheck.do'),
                wrap: true,
                render: (f) => t(`deviceCheck.do.${f.kind}`),
              },
            ]}
          />
        ) : null}
        {[...waiting].map(([awb, codes]) => (
          <p key={awb}>
            {t('deviceCheck.waiting', { awb, n: String(codes.length) })}{' '}
            <span className="ocs-muted">{codes.join(', ')}</span>
          </p>
        ))}
      </Card>
    </>
  );
}
