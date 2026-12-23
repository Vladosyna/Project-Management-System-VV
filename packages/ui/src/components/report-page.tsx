// A page the client receives (visual audit, 23 Dec): logo, client, date, then only what the client may read. Always light, as
// it is paper; in print it stands alone, without the app around it.
import type { ReactNode } from 'react';
import logoBlue from '../assets/vionvision-logo-blue.svg';
import { useI18n } from '../i18n-context.tsx';

export function ReportPage(props: {
  title: string;
  client: string;
  date: string;
  foot: string;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <article className="ocs-sheet" data-theme="light" aria-label={props.title}>
      <header className="ocs-sheet__head">
        <img src={logoBlue} alt={t('brand.name')} />
        <p>
          <strong>{props.client}</strong>
          <br />
          {props.date}
        </p>
      </header>
      <h2 className="ocs-sheet__title">{props.title}</h2>
      {props.children}
      <footer className="ocs-sheet__foot">{props.foot}</footer>
    </article>
  );
}

export function ReportSection(props: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={props.id}>
      <h3 id={props.id}>{props.title}</h3>
      {props.children}
    </section>
  );
}
