// Intake tab (E2, SOP-DEL-01 §6): what a card says once it can no longer be edited, so that the Delivery Director reviews
// the items themselves and the PM can look them up later.
import { StatusChip, useI18n } from '@ocs/ui';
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
      <table className="ocs-table">
        <thead>
          <tr>
            <th scope="col">{t('intake.col.item')}</th>
            <th scope="col">{t('intake.col.state')}</th>
            <th scope="col">{t('intake.col.detail')}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.code}>
              <th scope="row">
                {i.code} {t(`intake.item.${i.code}`)}
              </th>
              <td>
                <StatusChip tone={i.status === 'na' ? 'wait' : 'ok'}>
                  {t(`intake.state.${i.status}`)}
                </StatusChip>
              </td>
              <td>
                {i.status === 'na'
                  ? i.naReason
                  : i.code.startsWith('F')
                    ? t('intake.restricted')
                    : [i.value, i.fileRef].filter(Boolean).join(' · ') || t('intake.noDetail')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <CardListsView lists={listsOf(content)} />
    </>
  );
}
