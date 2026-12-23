// Intake tab (E2, SOP-DEL-01 §6): what a card says, so that the Delivery Director reviews
// the items themselves and the PM can look them up later.
import { DataTable, StatusChip, useI18n } from '@ocs/ui';
import type { HandoverCardView } from '../api.ts';
import { listsOf } from '../card-content.ts';
import { CardListsView } from './card-lists.tsx';

export function CardItems(props: { card: HandoverCardView }) {
  const { t } = useI18n();
  const { items, content } = props.card;
  const id = content.identification;
  return (
    <>
      <p>
        {t('intake.projectName')}: {id?.projectName ?? '—'} · {t('intake.projectType')}:{' '}
        {id?.projectType ? t(`intake.type.${id.projectType}`) : '—'}
      </p>
      <p>
        {t('cardLists.legalEntity')}: {id?.clientLegalEntity ?? '—'} · {t('cardLists.addresses')}:{' '}
        {id?.siteAddresses ?? '—'}
      </p>
      <DataTable
        caption={t('intake.title')}
        rows={items}
        rowId={(i) => i.code}
        columns={[
          {
            key: 'item',
            label: t('intake.col.item'),
            phone: 'title',
            render: (i) => `${i.code} ${t(`intake.item.${i.code}`)}`,
          },
          {
            key: 'state',
            label: t('intake.col.state'),
            render: (i) => (
              <StatusChip tone={i.status === 'na' ? 'wait' : 'ok'}>
                {t(`intake.state.${i.status}`)}
              </StatusChip>
            ),
          },
          {
            key: 'detail',
            label: t('intake.col.detail'),
            render: (i) =>
              i.status === 'na'
                ? i.naReason
                : i.code.startsWith('F')
                  ? t('intake.restricted')
                  : [i.value, i.fileRef].filter(Boolean).join(' · ') || t('intake.noDetail'),
          },
        ]}
      />
      <CardListsView lists={listsOf(content)} />
    </>
  );
}
