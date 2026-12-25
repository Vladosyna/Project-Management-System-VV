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
  StatusChip,
  StoreHeader,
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
import { Day } from '../day.tsx';
import { feedText } from '../feed-text.ts';
import { countryName, dayLabel } from '../dates.ts';
import { nextStepOf } from '../next-step.ts';
import { storeGates } from '../project-views.ts';
import { sourceLabel } from '../source.ts';
import { useStoreFacts } from '../store-facts.ts';
import { CommentToAction } from './comment-to-action.tsx';
import { AiProposalList } from './site-ai-proposals.tsx';
import { SiteAccuracy } from './site-accuracy.tsx';
import { SiteCalibration } from './site-calibration.tsx';
import { SiteDevices } from './site-devices.tsx';
import { RestrictedNotes } from './restricted-notes.tsx';
import { SiteIntake } from './site-intake.tsx';
import { SiteLifecycle, STEP_LABELS } from './site-lifecycle.tsx';
import { SiteNetwork } from './site-network.tsx';
import { SiteActions } from './site-actions.tsx';
import { SiteCommercial } from './site-commercial.tsx';
import { SiteProposalBlock } from './site-proposal.tsx';
import { SiteInstallers } from './site-installers.tsx';
import { SiteFiles } from './site-files.tsx';
import { SiteInstallation } from './site-installation.tsx';
import { SiteForms } from './site-forms.tsx';
import { MarketLinkCard } from './market-link.tsx';
import { SiteNotes } from './site-notes.tsx';
import { SiteTickets } from './site-tickets.tsx';
import { SitePoLetter } from './site-po-letter.tsx';
import { SiteOpenCases } from './site-open-cases.tsx';
import { SiteSettings } from './site-settings.tsx';
import { SiteValues } from './site-values.tsx';
import { INSTALLATION_PARTS, SITE_TABS, SiteOverview, type SiteTab } from './site-overview.tsx';
import { Link } from '@tanstack/react-router';
import { VisitForm } from './visit-form.tsx';

type State =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'missing' }
  | { kind: 'loaded'; site: SiteSummary; client: ClientSummary | undefined; feed: FeedItem[] };

export function SitePage(props: { siteId: string; tab?: SiteTab; roles: readonly string[] }) {
  const tab = props.tab ?? 'overview';
  const setsRules = props.roles.some((r) => r === 'director' || r === 'sponsor');
  const showInstallation = props.roles.some((role) => role === 'director' || role === 'pm' || role === 'rnd');
  const { t, language } = useI18n();
  const [state, setState] = useState<State>({ kind: 'loading' });

  /** Saving the card can name the Sales owner, who then reads the restricted notes (D-28). */
  const [cardSaved, setCardSaved] = useState(0);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [formsRead, setFormsRead] = useState(0); // read again after answers came from a workbook
  const [body, setBody] = useState('');
  const [mentions, setMentions] = useState<string[]>([]);
  const [decided, setDecided] = useState(0);
  const facts = useStoreFacts(props.siteId, `${tab}-${String(decided)}`);
  const changed = () => {
    setDecided((n) => n + 1);
  };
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
  const { life } = facts;
  const next = nextStepOf(facts.actions ?? []);
  const done = life?.stage === 'installed' || life?.stage === 'accepted';
  /** The real day stands first, the plan beside it only when it differs. */
  const installedOn = life?.steps.find((s) => s.step === 'installed')?.doneOn;
  /** One tab for the way to the installation; once installed it is the history and stands last. */
  const inInstallation = (INSTALLATION_PARTS as readonly string[]).includes(tab);
  const installationTab: SiteTab = showInstallation && !installedOn ? 'installation' : 'lifecycle';
  const rest = SITE_TABS.filter((k) => !(INSTALLATION_PARTS as readonly string[]).includes(k));
  const bar = installedOn
    ? [...rest, installationTab]
    : [...rest.slice(0, 1), installationTab, ...rest.slice(1)];
  const openItems = (facts.actions?.length ?? 0) + (facts.cases?.length ?? 0);
  const stepName = (key: string) => {
    const base = STEP_LABELS[key];
    return life?.gates.find((g) => g.key === key)?.name ?? (base ? t(base) : key);
  };
  return (
    <>
      <StoreHeader
        name={site.name}
        projectId={site.projectId}
        trail={[
          client?.name,
          countryName(site.countryCode, language),
          site.cityName,
          t('site.standard', { standard: site.standard }),
        ]
          .filter(Boolean)
          .join(', ')}
        stage={
          site.status && site.status !== 'open'
            ? { tone: 'wait', text: t(`site.status.${site.status}`) }
            : life?.camerasToRecord
              ? { tone: 'wait', text: t('lifecycle.toRecord') }
              : life
                ? {
                    tone: life.stage === 'installed' || life.stage === 'accepted' ? 'ok' : 'progress',
                    text: life.stage ? stepName(life.stage) : t('site.tile.notStarted'),
                  }
                : undefined
        }
        installation={
          installedOn ? (
            <>
              {dayLabel(installedOn, language)}{' '}
              {life.plannedInstallationDate && life.plannedInstallationDate !== installedOn ? (
                <span className="ocs-muted">
                  {t('store.plannedFor', { date: dayLabel(life.plannedInstallationDate, language) })}
                </span>
              ) : null}
            </>
          ) : life?.plannedInstallationDate ? (
            <>
              {dayLabel(life.plannedInstallationDate, language)}{' '}
              {life.installationAgreedOn ? null : (
                <span className="ocs-muted">{t('store.block.state.notAgreed')}</span>
              )}
            </>
          ) : (
            <span className="ocs-muted">{life ? t('projects.noDate') : '—'}</span>
          )
        }
        pm={
          [site.pmId, ...(site.extraPmIds ?? [])]
            .flatMap((id) => staff.find((s) => s.id === id)?.name ?? [])
            .join(', ') || <span className="ocs-muted">{t('site.pm.none')}</span>
        }
        gates={life ? storeGates(life, (d) => dayLabel(d, language)) : undefined}
        next={
          site.status && site.status !== 'open'
            ? {
                text: site.statusReason ?? '',
                who: dayLabel(site.statusSince ?? '', language),
                late: false,
                label: t(`site.status.${site.status}`),
              }
            : next
              ? {
                  text: next.title,
                  who: [next.owner.name, dayLabel(next.due, language)].filter(Boolean).join(', '),
                  late: next.overdue,
                }
              : facts.actions && life && !done
                ? { text: t('store.nextStep.none'), who: t('store.nextStep.how'), late: false }
                : undefined
        }
        actions={
          life && tab !== 'lifecycle' ? (
            <Link
              className="ocs-button ocs-button--primary"
              to="/sites/$siteId/$tab"
              params={{ siteId: props.siteId, tab: 'lifecycle' }}
              search={{ form: 'step' }}
            >
              {t('lifecycle.record')}
            </Link>
          ) : null
        }
        tabs={
          <nav className="ocs-tabs" aria-label={t('site.tabs')}>
            {bar.map((key) => (
              <SiteTabLink
                key={key}
                siteId={props.siteId}
                tab={key}
                current={inInstallation && key === installationTab ? key : tab}
                {...(key === installationTab
                  ? { label: t(installedOn ? 'site.tab.history' : 'site.tab.installation') }
                  : {})}
                {...(key === 'open' ? { count: openItems } : {})}
              />
            ))}
          </nav>
        }
      />
      <div className="ocs-stack">
        {inInstallation ? (
          <nav className="ocs-tabs ocs-tabs--sub" aria-label={t('site.parts')}>
            {INSTALLATION_PARTS.filter((key) => key !== 'installation' || showInstallation).map((key) => (
              <SiteTabLink
                key={key}
                siteId={props.siteId}
                tab={key}
                current={tab}
                {...(key === 'installation' ? { label: t('site.part.points') } : {})}
              />
            ))}
          </nav>
        ) : null}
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
          <SiteOverview
            site={site}
            feed={feed}
            facts={facts}
            settings={
              <Card title={t('site.tab.settings')} titleId="site-settings">
                <SiteSettings
                  site={site}
                  staff={staff}
                  isDirector={props.roles.includes('director')}
                  onDone={reload}
                />
              </Card>
            }
            values={<SiteValues key={props.siteId} site={site} roles={props.roles} />}
            notes={
              <Card title={t('notes.title')} titleId="site-notes">
                <SiteNotes siteId={props.siteId} onChange={reload} />
              </Card>
            }
          />
        ) : null}
        {tab === 'intake' ? (
          <Card title={t('intake.title')} titleId="site-intake">
            <SiteIntake
              siteId={props.siteId}
              canSwitch={setsRules}
              roles={props.roles}
              staff={staff}
              onSaved={() => {
                setCardSaved((v) => v + 1);
              }}
            />
          </Card>
        ) : null}
        {tab === 'intake' ? <RestrictedNotes key={cardSaved} siteId={props.siteId} /> : null}
        {tab === 'installation' ? (
          showInstallation ? (
            <SiteInstallation key={props.siteId} site={site} />
          ) : (
            <FormMessage tone="error">{t('workbench.forbidden')}</FormMessage>
          )
        ) : null}
        {tab === 'forms' ? (
          <Card title={t('site.tab.forms')} titleId="site-forms">
            <MarketLinkCard
              clientId={site.clientId}
              countryCode={site.countryCode}
              canIssue={props.roles.some((r) => r === 'director' || r === 'pm')}
              onAnswers={() => {
                setFormsRead((n) => n + 1);
              }}
            />
            <SiteForms key={formsRead} siteId={props.siteId} canSetUp={setsRules} />
          </Card>
        ) : null}
        {tab === 'lifecycle' ? (
          <Card title={t('site.tab.lifecycle')} titleId="site-lifecycle">
            <SiteLifecycle siteId={props.siteId} roles={props.roles} onChange={changed} />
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
            <SiteDevices
              key={decided}
              siteId={props.siteId}
              canArchive={props.roles.some((r) => r === 'director' || r === 'rnd')}
            />
          </Card>
        ) : null}
        {tab === 'technical' ? (
          <Card title={t('site.tab.network')} titleId="site-network">
            <SiteNetwork key={decided} siteId={props.siteId} />
          </Card>
        ) : null}
        {tab === 'technical' ? (
          <Card title={t('calibration.title')} titleId="site-calibration">
            <SiteCalibration
              siteId={props.siteId}
              canWrite={props.roles.some((r) => r === 'director' || r === 'pm' || r === 'rnd')}
            />
          </Card>
        ) : null}
        {tab === 'technical' ? (
          <Card title={t('accuracy.title')} titleId="site-accuracy">
            <SiteAccuracy
              siteId={props.siteId}
              canSet={props.roles.some((r) => r === 'director' || r === 'pm')}
            />
          </Card>
        ) : null}
        {tab === 'open' ? (
          <Card title={t('site.tab.actions')} titleId="site-actions">
            <SiteActions
              siteId={props.siteId}
              canChoose={props.roles.some((r) => r === 'director' || r === 'pm')}
              onChange={changed}
            />
          </Card>
        ) : null}
        {tab === 'open' ? (
          <Card title={t('site.cases.heading')} titleId="site-open-cases">
            <SiteOpenCases siteId={props.siteId} />
          </Card>
        ) : null}
        {tab === 'open' ? (
          <Card title={t('nav.tickets')} titleId="site-tickets">
            <SiteTickets siteId={props.siteId} />
          </Card>
        ) : null}
        {tab === 'commercial' ? (
          <Card title={t('site.tab.commercial')} titleId="site-commercial">
            <SiteCommercial siteId={props.siteId} />
          </Card>
        ) : null}
        {tab === 'commercial' ? (
          <Card title={t('poLetter.title')} titleId="site-po-letter">
            <SitePoLetter siteId={props.siteId} roles={props.roles} />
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
                    <Day on={item.at} /> · {t(`site.kind.${item.kind}`)}
                    {typeof item.detail.coverage === 'string'
                      ? ` · ${t('site.coverage', { coverage: item.detail.coverage })}`
                      : ''}{' '}
                    {item.detail.escalate === true ? <StatusChip tone="escalated" /> : null}
                  </div>
                  <div className="ocs-board__title">{feedText(t, item)}</div>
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
function SiteTabLink(props: {
  siteId: string;
  tab: SiteTab;
  current: SiteTab;
  label?: string;
  count?: number;
}) {
  const { t } = useI18n();
  return (
    <Link
      to={props.tab === 'overview' ? '/sites/$siteId' : '/sites/$siteId/$tab'}
      params={props.tab === 'overview' ? { siteId: props.siteId } : { siteId: props.siteId, tab: props.tab }}
      aria-current={props.tab === props.current ? 'page' : undefined}
      activeOptions={{ exact: true }}
    >
      {props.label ?? t(`site.tab.${props.tab}`)}
      {props.count ? (
        <span className="ocs-tabs__count" aria-hidden="true">
          {props.count}
        </span>
      ) : null}
    </Link>
  );
}
