// PC AC2, D-50: who comes to the store, so that the market can let them in: the people a project manager confirmed, until
// the visit is closed. The installer company is never named. Shown under the list for all stores and on top of one store.
import { Card, DataTable, useI18n } from '@ocs/ui';
import { dayLabel } from '../dates.ts';
import type { MarketData } from '../market-page.ts';

export function MarketVisits(props: Pick<MarketData, 'visits' | 'stores'> & { siteId?: string | undefined }) {
  const { t, language } = useI18n();
  const people = props.visits
    .filter((v) => props.siteId === undefined || v.siteId === props.siteId)
    .flatMap((v) => v.members.map((m, n) => ({ ...m, ...v, key: `${v.siteId} ${v.on} ${String(n)}` })));
  if (people.length === 0) return null;
  const nameOf = (id: string) => props.stores.find((s) => s.id === id)?.name ?? '';
  return (
    <Card title={t('market.visits')} titleId="market-visits">
      <p>{t('market.visits.hint')}</p>
      <DataTable
        caption={t('market.visits')}
        rows={people}
        rowId={(p) => p.key}
        columns={[
          {
            key: 'name',
            label: t('market.visits.name'),
            phone: 'title',
            render: (p) => `${p.firstName} ${p.lastName}`,
          },
          ...(props.siteId === undefined
            ? [
                {
                  key: 'store',
                  label: t('cabinet.store'),
                  render: (p: (typeof people)[number]) => nameOf(p.siteId),
                },
              ]
            : []),
          { key: 'date', label: t('market.visits.date'), render: (p) => dayLabel(p.on, language) },
          { key: 'phone', label: t('crew.phone'), render: (p) => p.phone },
          { key: 'vehicle', label: t('market.visits.vehicle'), render: (p) => p.vehicle ?? '—' },
        ]}
      />
    </Card>
  );
}
