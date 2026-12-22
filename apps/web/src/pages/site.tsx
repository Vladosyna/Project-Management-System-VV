// /sites/$siteId — one project/site, from the Site mockup. Today: header and "Timeline & comments" (the
// project feed, E5 AC4, source on every item) with a comment box that can @mention staff (AC2).
// Devices & network arrive with E4, algorithms with E7.
import { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Card,
  CheckboxGroup,
  Form,
  FormMessage,
  PageHeader,
  StatusChip,
  TextArea,
  useI18n,
} from '@ocs/ui';
import {
  addComment,
  setHiddenFromClient,
  loadSite,
  loadStaff,
  type ClientSummary,
  type FeedItem,
  type SiteSummary,
  type StaffMember,
} from '../api.ts';
import { sourceLabel } from '../source.ts';
import { CommentToAction } from './comment-to-action.tsx';
import { AssignPm } from './assign-pm.tsx';
import { DeviceAlerts } from './device-alerts.tsx';
import { AiProposalList } from './site-ai-proposals.tsx';
import { SiteDevices } from './site-devices.tsx';
import { SiteIntake } from './site-intake.tsx';
import { SiteLifecycle } from './site-lifecycle.tsx';
import { SiteNetwork } from './site-network.tsx';
import { SiteActions } from './site-actions.tsx';
import { SiteCommercial } from './site-commercial.tsx';
import { SiteProposalBlock } from './site-proposal.tsx';
import { SiteInstallers } from './site-installers.tsx';
import { SiteFiles } from './site-files.tsx';
import { SiteInstallation } from './site-installation.tsx';
import { SiteForms } from './site-forms.tsx';
import { SiteNotes } from './site-notes.tsx';
import { SiteOpenCases } from './site-open-cases.tsx';
import { SITE_MORE, SITE_SECTIONS, SiteOverview, type SiteTab } from './site-overview.tsx';
import { Link } from '@tanstack/react-router';
import { VisitForm } from './visit-form.tsx';

type State =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'missing' }
  | { kind: 'loaded'; site: SiteSummary; client: ClientSummary | undefined; feed: FeedItem[] };

export function SitePage(props: { siteId: string; tab?: SiteTab; roles: readonly string[] }) {
  const tab = props.tab ?? 'overview';
  const showInstallation = props.roles.some((role) => role === 'director' || role === 'pm' || role === 'rnd');
  const { t } = useI18n();
  const [state, setState] = useState<State>({ kind: 'loading' });

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [body, setBody] = useState('');
  const [mentions, setMentions] = useState<string[]>([]);
  const [decided, setDecided] = useState(0);
  const [commentError, setCommentError] = useState<'failed' | 'forbidden' | null>(null);

  const reload = useCallback(() => {
    loadSite(props.siteId).then(
      (data) => {
        setState(data ? { kind: 'loaded', ...data } : { kind: 'missing' });
      },
      () => {
        setState({ kind: 'failed' });
      },
    );
  }, [props.siteId]);

  useEffect(() => {
    reload();
    loadStaff().then(setStaff, () => {
      setStaff([]);
    });
  }, [reload]);

  const submit = async () => {
    setCommentError(null);
    try {
      if ((await addComment(props.siteId, body, mentions)) === 'forbidden') {
        setCommentError('forbidden');
        return;
      }
      setBody('');
      setMentions([]);
      reload();
    } catch {
      setCommentError('failed');
    }
  };

  if (state.kind === 'loading') return <p>{t('common.loading')}</p>;
  if (state.kind === 'failed') return <FormMessage tone="error">{t('site.failed')}</FormMessage>;
  if (state.kind === 'missing') return <FormMessage tone="error">{t('site.missing')}</FormMessage>;

  const { site, client, feed } = state;
  return (
    <>
      <PageHeader
        eyebrow={`/ ${client?.name ?? ''} / ${site.cityName} · ${site.projectId}`}
        title={`${site.name} · ${t('site.standard', { standard: site.standard })}`}
      />
      <nav className="ocs-tabs" aria-label={t('site.tabs')}>
        {SITE_SECTIONS.filter((key) => key !== 'installation' || showInstallation).map((key) => (
          <SiteTabLink key={key} siteId={props.siteId} tab={key} current={tab} />
        ))}
        <span className="ocs-tabs__more" aria-label={t('site.more')}>
          {t('site.more')}:{' '}
          {SITE_MORE.map((key) => (
            <SiteTabLink key={key} siteId={props.siteId} tab={key} current={tab} />
          ))}
        </span>
      </nav>
      <div className="ocs-stack">
        {tab === 'overview' ? (
          <AiProposalList
            key={props.siteId}
            siteId={props.siteId}
            onDecided={() => {
              setDecided((n) => n + 1);
              reload();
            }}
          />
        ) : null}
        {tab === 'overview' ? (
          <Card title={t('notes.title')} titleId="site-notes">
            <SiteNotes siteId={props.siteId} onChange={reload} />
          </Card>
        ) : null}
        {tab === 'overview' ? (
          <SiteOverview key={`${props.siteId}-${String(decided)}`} site={site} feed={feed} />
        ) : null}
        {tab === 'intake' ? (
          <Card title={t('intake.title')} titleId="site-intake">
            <SiteIntake siteId={props.siteId} />
          </Card>
        ) : null}
        {tab === 'installation' ? (
          showInstallation ? (
            <SiteInstallation key={props.siteId} site={site} />
          ) : (
            <FormMessage tone="error">{t('workbench.forbidden')}</FormMessage>
          )
        ) : null}
        {tab === 'forms' ? (
          <Card title={t('site.tab.forms')} titleId="site-forms">
            <SiteForms siteId={props.siteId} />
          </Card>
        ) : null}
        {tab === 'lifecycle' ? (
          <Card title={t('site.tab.lifecycle')} titleId="site-lifecycle">
            <SiteLifecycle siteId={props.siteId} />
          </Card>
        ) : null}
        {tab === 'technical' ? (
          <AiProposalList
            key={props.siteId}
            siteId={props.siteId}
            onDecided={() => {
              setDecided((n) => n + 1);
            }}
          />
        ) : null}
        {tab === 'technical' ? (
          <Card title={t('site.devices')} titleId="site-devices">
            <SiteDevices key={decided} siteId={props.siteId} />
          </Card>
        ) : null}
        {tab === 'technical' ? (
          <Card title={t('site.tab.network')} titleId="site-network">
            <SiteNetwork key={decided} siteId={props.siteId} />
          </Card>
        ) : null}
        {tab === 'open' ? (
          <Card title={t('site.tab.actions')} titleId="site-actions">
            <SiteActions siteId={props.siteId} />
          </Card>
        ) : null}
        {tab === 'open' ? (
          <Card title={t('site.cases.heading')} titleId="site-open-cases">
            <SiteOpenCases siteId={props.siteId} />
          </Card>
        ) : null}
        {tab === 'commercial' ? (
          <Card title={t('site.tab.commercial')} titleId="site-commercial">
            <SiteCommercial siteId={props.siteId} />
          </Card>
        ) : null}
        {tab === 'technical' ? (
          <Card title={t('proposal.title')} titleId="site-proposal">
            <SiteProposalBlock key={decided} siteId={props.siteId} />
          </Card>
        ) : null}
        {tab === 'technical' ? (
          <Card title={t('site.tab.installers')} titleId="site-installers">
            <SiteInstallers
              key={decided}
              siteId={props.siteId}
              clientId={site.clientId}
              countryCode={site.countryCode}
            />
          </Card>
        ) : null}
        {tab === 'files' ? (
          <Card title={t('site.tab.files')} titleId="site-files">
            <SiteFiles siteId={props.siteId} />
          </Card>
        ) : null}
        {tab === 'settings' ? (
          <Card title={t('site.tab.settings')} titleId="site-settings">
            <AssignPm
              site={site}
              staff={staff}
              canAssign={props.roles.includes('director')}
              onDone={reload}
            />
            <DeviceAlerts site={site} onDone={reload} />
          </Card>
        ) : null}
        {tab === 'discussion' ? (
          <Card title={t('site.timeline')} titleId="site-timeline">
            <VisitForm siteId={props.siteId} staff={staff} onDone={reload} />
            <Form onSubmit={submit}>
              <TextArea
                id="comment-body"
                label={t('site.comment')}
                value={body}
                required
                onChange={(e) => {
                  setBody(e.currentTarget.value);
                }}
              />
              {staff.length > 0 ? (
                <CheckboxGroup
                  legend={t('site.mention')}
                  options={staff.map((s) => ({ id: s.id, label: s.name }))}
                  value={mentions}
                  onChange={setMentions}
                />
              ) : null}
              {commentError ? (
                <FormMessage tone="error">
                  {t(commentError === 'forbidden' ? 'site.commentForbidden' : 'site.commentFailed')}
                </FormMessage>
              ) : null}
              <div>
                <Button type="submit" disabled={body.trim() === ''}>
                  {t('site.addComment')}
                </Button>
              </div>
            </Form>
            {feed.length === 0 ? <p>{t('site.timelineEmpty')}</p> : null}
            <ul className="ocs-board__list">
              {feed.map((item) => (
                <li key={`${item.kind}-${item.id}`} className="ocs-board__card">
                  <div className="ocs-board__meta">
                    {item.at.slice(0, 10)} · {t(`site.kind.${item.kind}`)}
                    {typeof item.detail.coverage === 'string'
                      ? ` · ${t('site.coverage', { coverage: item.detail.coverage })}`
                      : ''}{' '}
                    {item.detail.escalate === true ? <StatusChip tone="escalated" /> : null}
                  </div>
                  <div className="ocs-board__title">{item.text}</div>
                  <div className="ocs-board__meta">{sourceLabel(t, item.source)}</div>
                  {item.kind === 'comment' ? (
                    <CommentToAction commentId={item.id} staff={staff} onDone={reload} />
                  ) : null}
                  {item.visibility === 'client' ? (
                    <div className="ocs-board__meta">
                      {t(item.hiddenFromClient ? 'site.hiddenFromClient' : 'site.shownToClient')}{' '}
                      <Button
                        type="button"
                        onClick={() => {
                          void setHiddenFromClient(props.siteId, item, !item.hiddenFromClient).then(reload);
                        }}
                      >
                        {t(item.hiddenFromClient ? 'site.showToClient' : 'site.hideFromClient')}
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>
    </>
  );
}

/** One link of the section bar; Overview's path is a prefix of every section's, so it matches exactly. */
function SiteTabLink(props: { siteId: string; tab: SiteTab; current: SiteTab }) {
  const { t } = useI18n();
  return (
    <Link
      to={props.tab === 'overview' ? '/sites/$siteId' : '/sites/$siteId/$tab'}
      params={props.tab === 'overview' ? { siteId: props.siteId } : { siteId: props.siteId, tab: props.tab }}
      aria-current={props.tab === props.current ? 'page' : undefined}
      activeOptions={{ exact: true }}
    >
      {t(`site.tab.${props.tab}`)}
    </Link>
  );
}
