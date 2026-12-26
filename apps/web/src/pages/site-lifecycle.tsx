// Lifecycle tab (E3, SOP-DEL-04): the base steps with their dates and evidence, the client's gates, the planned
// installation date with R9 readiness, and forms to record the next step or set the date.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import {
  Button,
  CheckboxGroup,
  Form,
  FormMessage,
  SelectField,
  SidePanel,
  StatusChip,
  TextField,
  useI18n,
} from '@ocs/ui';
import { CorrectStepForm, EVIDENCE_KINDS } from './correct-step-form.tsx';
import { PlanDateForm } from './plan-date-form.tsx';
import { baseStepsLeft } from './next-steps.ts';
import { StepChecklistNote } from './step-checklist.tsx';
import { loadLifecycle, writeLifecycle, type EvidenceKind, type SiteLifecycle as Lifecycle } from '../api.ts';
import { Day } from '../day.tsx';
import { dayLabel } from '../dates.ts';
import { installationDay } from '../store-facts.ts';
import { useAddress } from '../use-address.ts';

export const STEP_LABELS: Record<
  string,
  `lifecycle.step.${'card_requested' | 'card_received' | 'card_complete' | 'readiness_confirmed' | 'go_no_go' | 'installed' | 'accepted'}`
> = {
  card_requested: 'lifecycle.step.card_requested',
  card_received: 'lifecycle.step.card_received',
  card_complete: 'lifecycle.step.card_complete',
  readiness_confirmed: 'lifecycle.step.readiness_confirmed',
  go_no_go: 'lifecycle.step.go_no_go',
  installed: 'lifecycle.step.installed',
  accepted: 'lifecycle.step.accepted',
};

/** SOP-DEL-04 §3, D-70: the client confirms these, so the proof is needed. */
const CONFIRMED = ['readiness_confirmed', 'accepted'];

type Outcome = 'ok' | 'forbidden' | 'rule' | 'conflict' | 'invalid' | 'failed';

export function SiteLifecycle(props: { siteId: string; roles: readonly string[]; onChange?: () => void }) {
  const { t, language } = useI18n();
  /** `form` in the address: the open form, so Record a step in the store header leads straight to it. */
  const address = useAddress();
  const form = address.get('form');
  const show = (next: string) => {
    setOutcome(null);
    address.set({ form: next === form ? '' : next });
  };
  const [data, setData] = useState<Lifecycle | 'forbidden' | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  const [chosen, setStep] = useState('');
  const [doneOn, setDoneOn] = useState('');
  const [evidence, setEvidence] = useState('');
  const [withEarlier, setWithEarlier] = useState(false);
  const [openReason, setOpenReason] = useState('');
  const [poReason, setPoReason] = useState('');
  const [kind, setKind] = useState<EvidenceKind | ''>('');
  const [agreedOn, setAgreedOn] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  useEffect(() => {
    loadLifecycle(props.siteId).then(
      (d) => {
        setData(d ?? 'forbidden');
      },
      () => {
        setData('failed');
      },
    );
  }, [props.siteId, version]);

  if (data === null) return <p>{t('common.loading')}</p>;
  if (data === 'forbidden') return <p>{t('site.tile.noAccess')}</p>;
  if (data === 'failed') return <FormMessage tone="error">{t('lifecycle.failed')}</FormMessage>;
  const done = new Map(data.steps.map((s) => [s.step, s]));
  // A gate passed by a record (PO, DPIA) is not typed a second time; one that is a base step stands there as the step.
  const openGates = data.gates.filter((g) => g.status !== 'passed' && g.step === g.key).map((g) => g.key);
  const left = baseStepsLeft(data);
  const options = [...left.open, ...openGates];
  const step = chosen || left.next;
  const installed = done.has('installed');
  const day = installationDay(data);
  /** D-92: `form=correct:<step>` in the address opens the correction of that step, for a director or PM. */
  const mayCorrect = props.roles.some((r) => r === 'director' || r === 'pm');
  const correcting = mayCorrect && form.startsWith('correct:') ? form.slice('correct:'.length) : '';
  const wrong = done.get(correcting);
  const panel = form === 'step' || form === 'date' || wrong !== undefined;
  const label = (key: string) => {
    const gate = data.gates.find((g) => g.key === key)?.name;
    const base = STEP_LABELS[key];
    return gate ?? (base ? t(base) : key);
  };
  const correct = (key: string) =>
    mayCorrect && done.has(key) ? (
      <Button
        size="sm"
        variant="secondary"
        aria-label={`${t('lifecycle.correct')}: ${label(key)}`}
        aria-expanded={correcting === key}
        onClick={() => {
          show(`correct:${key}`);
        }}
      >
        {t('lifecycle.correct')}
      </Button>
    ) : null;
  const proof = (key: string) => {
    const s = done.get(key);
    const evidence = s?.evidenceKind
      ? `${t(`lifecycle.evidenceKind.${s.evidenceKind}`)}: ${s.evidence ?? ''}`
      : s?.evidence;
    return [evidence, s?.note].filter(Boolean).join(' · ');
  };
  // SOP-DEL-04 §1, E3 AC1: say what is missing before the person presses, not after a refusal.
  const missing = data.baseSteps
    .slice(0, Math.max(0, data.baseSteps.indexOf(step)))
    .filter((k) => !data.optionalSteps.includes(k) && !done.has(k));
  const cardMissing = !data.optionalSteps.includes('card_complete') && !done.has('card_complete');
  const noProof = evidence.trim() === '' || kind === '';
  // R36: the readiness items that hold the go/no-go back.
  const open = step === 'go_no_go' ? (data.checklists.go_no_go?.open ?? []) : [];
  // R48: no confirmed PO covers the store.
  const noPo = data.gates.some((g) => g.key === step && g.needsPo);
  const send = async (run: () => ReturnType<typeof writeLifecycle>) => {
    setOutcome(null);
    try {
      const result = await run();
      setOutcome(result);
      if (result === 'ok') {
        setStep('');
        setDoneOn('');
        setKind('');
        setEvidence('');
        setWithEarlier(false);
        setOpenReason('');
        setPoReason('');
        address.set({ form: '' });
        setVersion((v) => v + 1);
        props.onChange?.();
      }
    } catch {
      setOutcome('failed');
    }
  };

  const result = outcome ? (
    <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`lifecycle.outcome.${outcome}`)}</FormMessage>
  ) : null;

  return (
    <div className="ocs-stack">
      {day.installed ? (
        <p>
          {t('store.installedOn')}: <Day on={day.on} />
          {day.planned ? ` · ${t('store.plannedFor', { on: dayLabel(day.planned, language) })}` : ''}
        </p>
      ) : (
        <p>
          {t('lifecycle.planned')}: <Day on={data.plannedInstallationDate} />
          {data.workingDaysToInstallation !== null
            ? ` · ${t('lifecycle.daysTo', { days: String(data.workingDaysToInstallation) })}`
            : ''}
          {data.readinessAtRisk ? (
            <>
              {' '}
              <StatusChip tone="escalated" /> {t('lifecycle.readinessAtRisk')}
            </>
          ) : null}
          {/* R8 (D-44 (4)): the planned date must be agreed with the market by D−20; a new date clears it. */}
          {data.plannedInstallationDate && data.installationAgreedOn
            ? ` · ${t('lifecycle.agreedOn', { on: dayLabel(data.installationAgreedOn, language) })}`
            : null}
          {data.plannedInstallationDate && !data.installationAgreedOn ? (
            <>
              {` · ${t('lifecycle.notAgreed')} `}
              <Button
                variant="secondary"
                onClick={() =>
                  void send(() =>
                    writeLifecycle('POST', props.siteId, 'installation/agree', agreedOn ? { agreedOn } : {}),
                  )
                }
              >
                {t('lifecycle.agree')}
              </Button>
            </>
          ) : null}
        </p>
      )}
      {!day.installed && data.plannedInstallationDate && !data.installationAgreedOn ? (
        <TextField
          id="lifecycle-agreed-on"
          type="date"
          label={t('lifecycle.agreedOnField')}
          hint={t('lifecycle.agreedOnHint')}
          value={agreedOn}
          onChange={(e) => {
            setAgreedOn(e.currentTarget.value);
          }}
        />
      ) : null}
      {data.camerasToRecord ? (
        <FormMessage tone="error">
          {t('lifecycle.toRecord.cameras', { count: String(data.camerasToRecord) })}{' '}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setStep('installed');
              if (form !== 'step') show('step');
            }}
          >
            {t('lifecycle.toRecord.button')}
          </Button>
        </FormMessage>
      ) : null}
      <div className="ocs-row">
        <Button
          size="sm"
          aria-expanded={form === 'step'}
          onClick={() => {
            show('step');
          }}
        >
          {t('lifecycle.record')}
        </Button>
        {installed ? null : (
          <Button
            size="sm"
            aria-expanded={form === 'date'}
            onClick={() => {
              show('date');
            }}
          >
            {t('lifecycle.planOpen')}
          </Button>
        )}
      </div>
      <div className={panel ? 'ocs-split ocs-split--panel' : undefined}>
        <table className="ocs-table">
          <thead>
            <tr>
              <th scope="col">{t('lifecycle.col.step')}</th>
              <th scope="col">{t('lifecycle.col.date')}</th>
              <th scope="col">{t('lifecycle.col.evidence')}</th>
            </tr>
          </thead>
          <tbody>
            {data.baseSteps.map((key) => (
              <tr key={key}>
                <td>{label(key)}</td>
                <td>
                  {left.passedBy.includes(key) ? (
                    t('lifecycle.stepSkipped')
                  ) : (
                    <Day on={done.get(key)?.doneOn} />
                  )}
                </td>
                <td>
                  {proof(key)} {correct(key)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {form === 'step' ? (
          <SidePanel
            title={t('lifecycle.record')}
            onClose={() => {
              show('');
            }}
          >
            <Form
              onSubmit={() =>
                send(() =>
                  writeLifecycle('POST', props.siteId, 'steps', {
                    step,
                    doneOn,
                    ...(missing.length > 0 ? { withEarlier } : {}),
                    ...(evidence.trim() ? { evidence: evidence.trim() } : {}),
                    ...(kind ? { evidenceKind: kind } : {}),
                    ...(open.length > 0 ? { openItemsReason: openReason.trim() } : {}),
                    ...(noPo ? { noPoReason: poReason.trim() } : {}),
                  }),
                )
              }
            >
              <SelectField
                id="lifecycle-step"
                label={t('lifecycle.col.step')}
                value={step}
                options={[
                  ...(left.next ? [] : [{ value: '', label: '—' }]),
                  ...options.map((k) => ({ value: k, label: label(k) })),
                ]}
                onChange={(e) => {
                  setStep(e.currentTarget.value);
                  setWithEarlier(false);
                  setOpenReason('');
                  setPoReason('');
                }}
              />
              {missing.length > 0 ? (
                <CheckboxGroup
                  legend={t('lifecycle.missing', { steps: missing.map(label).join(', ') })}
                  options={[{ id: 'earlier', label: t('lifecycle.withEarlier') }]}
                  value={withEarlier ? ['earlier'] : []}
                  onChange={(v) => {
                    setWithEarlier(v.length > 0);
                  }}
                />
              ) : null}
              {step === 'card_complete' || step === 'readiness_confirmed' || step === 'accepted' ? (
                <StepChecklistNote
                  siteId={props.siteId}
                  checklist={data.checklists[step]}
                  card={step === 'card_complete'}
                  onUse={(proof) => {
                    setKind('record');
                    setEvidence(proof);
                  }}
                />
              ) : null}
              {open.length > 0 ? (
                <>
                  <FormMessage tone="error">
                    {t('lifecycle.goNoGo.open', {
                      items: open.map((o) => (language === 'zh' ? o.labelZh : o.labelEn)).join(', '),
                    })}{' '}
                    <Link to="/sites/$siteId/$tab" params={{ siteId: props.siteId, tab: 'forms' }}>
                      {t('lifecycle.checklist.open')}
                    </Link>
                  </FormMessage>
                  <TextField
                    id="lifecycle-open-reason"
                    label={t('lifecycle.goNoGo.reason')}
                    hint={t('lifecycle.goNoGo.reasonHint')}
                    value={openReason}
                    onChange={(e) => {
                      setOpenReason(e.currentTarget.value);
                    }}
                  />
                </>
              ) : null}
              {noPo ? (
                <>
                  <FormMessage tone="error">
                    {t('lifecycle.poGate.open')}{' '}
                    <Link to="/sites/$siteId/$tab" params={{ siteId: props.siteId, tab: 'commercial' }}>
                      {t('lifecycle.poGate.link')}
                    </Link>
                  </FormMessage>
                  <TextField
                    id="lifecycle-po-reason"
                    label={t('lifecycle.poGate.reason')}
                    hint={t('lifecycle.poGate.reasonHint')}
                    value={poReason}
                    onChange={(e) => {
                      setPoReason(e.currentTarget.value);
                    }}
                  />
                </>
              ) : null}
              <TextField
                id="lifecycle-date"
                type="date"
                label={t('lifecycle.col.date')}
                value={doneOn}
                onChange={(e) => {
                  setDoneOn(e.currentTarget.value);
                }}
              />
              <SelectField
                id="lifecycle-evidence-kind"
                label={t('lifecycle.evidenceKind')}
                value={kind}
                options={[
                  { value: '', label: '—' },
                  ...EVIDENCE_KINDS.map((k) => ({ value: k, label: t(`lifecycle.evidenceKind.${k}`) })),
                ]}
                onChange={(e) => {
                  setKind(EVIDENCE_KINDS.find((k) => k === e.currentTarget.value) ?? '');
                }}
              />
              <TextField
                id="lifecycle-evidence"
                label={t('lifecycle.col.evidence')}
                hint={t('lifecycle.evidenceHint')}
                value={evidence}
                onChange={(e) => {
                  setEvidence(e.currentTarget.value);
                }}
              />
              <div>
                <Button
                  type="submit"
                  disabled={
                    step === '' ||
                    doneOn === '' ||
                    (missing.length > 0 && !withEarlier) ||
                    (noPo && poReason.trim() === '') ||
                    (open.length > 0 && openReason.trim() === '') ||
                    (CONFIRMED.includes(step) && noProof) ||
                    (kind !== '' && evidence.trim() === '')
                  }
                >
                  {t('lifecycle.recordSave')}
                </Button>
              </div>
            </Form>
            {result}
          </SidePanel>
        ) : null}
        {wrong ? (
          <SidePanel
            title={`${t('lifecycle.correct')}: ${label(correcting)}`}
            onClose={() => {
              show('');
            }}
          >
            <CorrectStepForm
              key={wrong.id}
              recorded={wrong}
              onSave={(body) =>
                send(() =>
                  writeLifecycle('POST', props.siteId, 'steps/correct', { step: correcting, ...body }),
                )
              }
            />
            {result}
          </SidePanel>
        ) : null}
        {form === 'date' ? (
          <SidePanel
            title={t('lifecycle.planOpen')}
            onClose={() => {
              show('');
            }}
          >
            <PlanDateForm
              cardMissing={cardMissing}
              onSave={(date) => send(() => writeLifecycle('PUT', props.siteId, 'installation', { date }))}
            />
            {result}
          </SidePanel>
        ) : null}
      </div>
      {data.template ? (
        <>
          <h3>{data.template.name}</h3>
          <ul className="ocs-board__list">
            {data.gates.map((g) => (
              <li key={g.key} className="ocs-board__card">
                <div className="ocs-board__title">{g.name}</div>
                <div className="ocs-board__meta">
                  {t(`lifecycle.gate.${g.status}`)}
                  {g.doneOn ? ` · ${dayLabel(g.doneOn, language)}` : ''}
                  {g.status === 'passed' && proof(g.key) ? ` · ${proof(g.key)}` : ''} {correct(g.key)}
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {panel ? null : result}
    </div>
  );
}
