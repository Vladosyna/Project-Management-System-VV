// The inbox of AI proposals (D-69, ported from the design system): grouped by the message or file they were read from, the
// open one on the right, several decided at once, keys J K A E R Z, and Undo until a decision is sent.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button, SourceTag, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import { decideAiProposal, type AiProposal } from '../api.ts';
import { dayLabel } from '../dates.ts';
import { useHeldDecisions } from '../held-decisions.ts';
import { inWords, bySource, proposalTitle } from '../proposal-text.ts';
import { sourceIcon } from '../work-row.tsx';
import { DecisionCard, useProposalNames, type Decision, type DecisionOutcome } from './decision-card.tsx';

const UNDO_KEY = 'z';

export function DecisionInbox(props: { proposals: readonly AiProposal[]; onSent: () => void }) {
  const { t, language } = useI18n();
  const names = useProposalNames(props.proposals);
  const [gone, setGone] = useState<readonly string[]>([]);
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [errors, setErrors] = useState<ReadonlyMap<string, DecisionOutcome>>(new Map());
  const [current, setCurrent] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const active = useRef(false);
  const { held, hold, undo } = useHeldDecisions<Decision, DecisionOutcome>(decideAiProposal, (failed) => {
    setErrors(failed);
    setGone((g) => g.filter((id) => !failed.has(id)));
    props.onSent();
  });

  const groups = bySource(props.proposals.filter((p) => !gone.includes(p.id)));
  const flat = groups.flat();
  const at = Math.max(
    0,
    flat.findIndex((p) => p.id === current),
  );
  const open = flat[at];
  const chosen = picked.filter((id) => flat.some((p) => p.id === id));
  const title = (p: AiProposal) =>
    proposalTitle(inWords(p.targetCommand, p.input, t), names, t('aiProposals.unknown'));

  const leave = (ids: readonly string[]) => {
    const rest = flat.filter((p) => !ids.includes(p.id));
    setCurrent((rest.find((p) => flat.indexOf(p) > at) ?? rest.at(-1))?.id ?? null);
    setGone((g) => [...g, ...ids]);
    setPicked([]);
  };
  const decide = (ids: readonly string[], decision: Decision) => {
    leave(ids);
    hold({ ids, decision });
  };
  const takeBack = () => {
    const back = undo();
    if (!back) return;
    setGone((g) => g.filter((id) => !back.ids.includes(id)));
    setCurrent(back.ids[0] ?? null);
  };
  // A decided line leaves the page with the focus: the next one takes it, or the keys would stop working.
  useEffect(() => {
    if (active.current)
      box.current?.querySelector<HTMLElement>('.ocs-inbox__item button[aria-current="true"]')?.focus();
  }, [current, gone]);
  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input:not([type="checkbox"]),textarea,select')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    const step = key === 'j' || key === 'arrowdown' ? 1 : key === 'k' || key === 'arrowup' ? -1 : 0;
    if (step !== 0) {
      e.preventDefault();
      setCurrent(flat[Math.min(flat.length - 1, Math.max(0, at + step))]?.id ?? null);
    } else if (['a', 'e', 'r'].includes(key)) {
      e.preventDefault();
      box.current?.querySelector<HTMLButtonElement>(`[data-key="${key}"]`)?.click();
    } else if (key === UNDO_KEY) takeBack();
  };
  const flip = (ids: readonly string[], on: boolean) => {
    setPicked((p) => (on ? [...new Set([...p, ...ids])] : p.filter((id) => !ids.includes(id))));
  };

  return (
    <div
      className="ocs-inbox"
      role="group"
      aria-label={t('decisions.ai')}
      ref={box}
      onFocus={() => {
        active.current = true;
      }}
      onKeyDown={onKey}
    >
      <div className="ocs-inbox__list" role="region" aria-label={t('decisions.bySource')} tabIndex={0}>
        {groups.map((g) => {
          const first = g[0];
          if (!first) return null;
          const ids = g.map((p) => p.id);
          const name = first.source.label ?? first.source.ref;
          return (
            <section key={`${first.source.kind} ${first.source.ref}`}>
              <header className="ocs-inbox__source">
                <input
                  type="checkbox"
                  aria-label={t('decisions.selectAll', { source: name })}
                  checked={ids.every((id) => chosen.includes(id))}
                  onChange={(e) => {
                    flip(ids, e.currentTarget.checked);
                  }}
                />
                <SourceTag kind={sourceIcon(first.source.kind)}>{name}</SourceTag>
                <span className="ui-caption ocs-muted">
                  {dayLabel(first.proposedAt.slice(0, 10), language)}, {g.length}
                </span>
              </header>
              <ul>
                {g.map((p) => (
                  <li key={p.id} className={`ocs-inbox__item${p.id === open?.id ? ' is-current' : ''}`}>
                    <input
                      type="checkbox"
                      aria-label={t('table.select', { name: title(p) })}
                      checked={chosen.includes(p.id)}
                      onChange={(e) => {
                        flip([p.id], e.currentTarget.checked);
                      }}
                    />
                    <button
                      type="button"
                      aria-current={p.id === open?.id ? 'true' : undefined}
                      onClick={() => {
                        setCurrent(p.id);
                      }}
                    >
                      <span className="ui-table">{title(p)}</span>
                      <span className="ui-caption ocs-muted">
                        {[t(`aiProposals.target.${p.targetCommand}` as MessageKey), p.projectId]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {flat.length === 0 ? <p className="ocs-inbox__empty ui-table">{t('decisions.empty')}</p> : null}
      </div>
      <div className="ocs-inbox__detail">
        {open ? (
          <DecisionCard
            key={`${open.id} ${errors.get(open.id) ?? ''}`}
            p={open}
            names={names}
            showStore
            keys
            error={errors.get(open.id)}
            decide={async (d) => {
              if (d.decision !== 'edit') {
                decide([open.id], d);
                return 'ok';
              }
              // An edited value may be refused: sent at once, so the person can correct it here.
              const r = await decideAiProposal(open.id, d).catch(() => 'failed' as const);
              if (r === 'ok') {
                leave([open.id]);
                props.onSent();
              }
              return r;
            }}
          />
        ) : null}
      </div>
      {chosen.length > 0 ? (
        <div className="ocs-batch ui-table" role="region" aria-label={t('table.selected')}>
          <strong>{t('table.count', { count: String(chosen.length) })}</strong>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              decide(chosen, { decision: 'accept' });
            }}
          >
            {t('decisions.acceptAll')}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              decide(chosen, { decision: 'reject', reason: t('aiProposals.reason.recorded') });
            }}
          >
            {t('decisions.rejectRecorded')}
          </Button>
          <Button
            size="sm"
            variant="quiet"
            onClick={() => {
              setPicked([]);
            }}
          >
            {t('table.cancel')}
          </Button>
        </div>
      ) : held ? (
        <div className="ocs-toast ui-table" role="status">
          <span>
            {t(held.decision.decision === 'reject' ? 'decisions.rejected' : 'decisions.accepted', {
              count: String(held.ids.length),
            })}
          </span>
          <button type="button" className="ocs-toast__undo ui-label" onClick={takeBack}>
            {t('decisions.undo')}
          </button>
          <kbd className="ocs-kbd" aria-hidden="true">
            {UNDO_KEY.toUpperCase()}
          </kbd>
        </div>
      ) : null}
    </div>
  );
}
