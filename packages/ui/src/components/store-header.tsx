// The top of a store's page (D-69, from the design system): stage, installation, project manager, next gate, the next step
// with its owner and date, and the store's sections. It stays the same on every section.
import type { ReactNode } from 'react';
import { useI18n } from '../i18n-context.tsx';
import type { StatusTone } from './basics.tsx';
import { StatusChip, usePageTitle } from './basics.tsx';
import { GateTrack, type GateMark } from './gate-track.tsx';

export function StoreHeader(props: {
  name: string;
  projectId: string;
  /** Client, country, city, standard. */
  trail: string;
  stage?: { readonly tone: StatusTone; readonly text: string } | undefined;
  /** "Installed" once it is. */
  installationLabel?: string;
  installation: ReactNode;
  pm: ReactNode;
  gates?: readonly GateMark[] | undefined;
  next?:
    | {
        readonly text: string;
        readonly who: string;
        readonly late: boolean;
        /** Instead of "Next step": the store is on hold or closed, and this is why. */
        readonly label?: string;
      }
    | undefined;
  actions?: ReactNode;
  /** The sections of the store, a nav with class ocs-tabs. */
  tabs: ReactNode;
}) {
  const { t } = useI18n();
  usePageTitle(props.name);
  const fact = (label: string, value: ReactNode, className?: string) => (
    <div className={className}>
      <dt className="ui-label">{label}</dt>
      <dd className="ui-table">{value}</dd>
    </div>
  );
  return (
    <header className="ocs-store">
      <div className="ocs-store__top">
        <div>
          <p className="ocs-store__trail ui-caption">{props.trail}</p>
          <h1 className="ocs-store__name ui-title">{props.name}</h1>
          <span className="ocs-store__id ui-code">{props.projectId}</span>
        </div>
        <div className="ocs-store__actions">{props.actions}</div>
      </div>
      <dl className="ocs-store__facts">
        {props.stage
          ? fact(t('store.stage'), <StatusChip tone={props.stage.tone}>{props.stage.text}</StatusChip>)
          : null}
        {fact(props.installationLabel ?? t('store.installation'), props.installation)}
        {fact(t('site.pm'), props.pm)}
        {props.gates?.length
          ? fact(t('store.nextGate'), <GateTrack gates={props.gates} />, 'ocs-store__gates')
          : null}
      </dl>
      {props.next ? (
        <div className={`ocs-store__next${props.next.late ? ' ocs-store__next--late' : ''}`}>
          <span className="ui-label">{props.next.label ?? t('store.nextStep')}</span>
          <span>{props.next.text}</span>
          <span className="ui-table ocs-store__who">{props.next.who}</span>
        </div>
      ) : null}
      {props.tabs}
    </header>
  );
}
