// D-92: a wrong date or proof of a recorded step, put right with a reason. The step itself stays reached.
import { useState } from 'react';
import { Button, Form, SelectField, TextField, useI18n } from '@ocs/ui';
import type { EvidenceKind } from '../api.ts';

export const EVIDENCE_KINDS: readonly EvidenceKind[] = ['email', 'file', 'record'];

export function CorrectStepForm(props: {
  recorded: {
    readonly doneOn: string;
    readonly evidence: string | null;
    readonly evidenceKind: EvidenceKind | null;
  };
  onSave: (body: Record<string, string>) => Promise<void>;
}) {
  const { t } = useI18n();
  const [doneOn, setDoneOn] = useState(props.recorded.doneOn);
  const [kind, setKind] = useState<EvidenceKind | ''>(props.recorded.evidenceKind ?? '');
  const [evidence, setEvidence] = useState(props.recorded.evidence ?? '');
  const [reason, setReason] = useState('');
  const same =
    doneOn === props.recorded.doneOn &&
    kind === props.recorded.evidenceKind &&
    evidence.trim() === props.recorded.evidence;
  return (
    <Form
      onSubmit={() =>
        props.onSave({ doneOn, evidenceKind: kind, evidence: evidence.trim(), reason: reason.trim() })
      }
    >
      <TextField
        id="correct-date"
        type="date"
        label={t('lifecycle.col.date')}
        value={doneOn}
        onChange={(e) => {
          setDoneOn(e.currentTarget.value);
        }}
      />
      <SelectField
        id="correct-kind"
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
        id="correct-evidence"
        label={t('lifecycle.col.evidence')}
        hint={t('lifecycle.evidenceHint')}
        value={evidence}
        onChange={(e) => {
          setEvidence(e.currentTarget.value);
        }}
      />
      <TextField
        id="correct-reason"
        label={t('lifecycle.correct.reason')}
        hint={t('lifecycle.correct.hint')}
        value={reason}
        onChange={(e) => {
          setReason(e.currentTarget.value);
        }}
      />
      <div>
        <Button
          type="submit"
          disabled={same || doneOn === '' || kind === '' || evidence.trim() === '' || reason.trim() === ''}
        >
          {t('lifecycle.correct.save')}
        </Button>
      </div>
    </Form>
  );
}
