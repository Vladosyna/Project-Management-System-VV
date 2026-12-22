import { Card, PageHeader, useI18n } from '@ocs/ui';
import type { Me } from '../api.ts';
import { SectionTabs, TODAY_TABS } from '../section-tabs.tsx';
import { MyDesk } from './my-desk.tsx';

/** Today, tab Mine: the person's own actions, alerts, stores at risk and cases in one order (E5, E6, E8). */
export function HomePage(props: { me: Me }) {
  const { t, language } = useI18n();
  const today = new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-GB', { dateStyle: 'full' }).format(
    new Date(),
  );
  return (
    <>
      <PageHeader eyebrow={today} title={t('nav.today')} />
      <SectionTabs tabs={TODAY_TABS} section="today" />
      <MyDesk userId={props.me.id} />
    </>
  );
}

export function NotYetPage() {
  const { t } = useI18n();
  return (
    <Card>
      <p>{t('page.notYet')}</p>
    </Card>
  );
}
