// Vlad (24 Dec): on Projects, a PM or director records "installed" for the chosen stores, with one date and one proof.
// The steps missed before it are recorded too (D-79: the installation has taken place, nothing holds it back).
import { useState } from 'react';
import { Button, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import { writeLifecycle } from '../api.ts';
import { markInstalled, type MarkedStore } from '../mark-installed.ts';

const KINDS = ['email', 'file', 'record'] as const;

export function MarkInstalledForm(props: {
  /** The chosen stores that are not installed yet. */
  stores: readonly MarkedStore[];
  today: string;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [doneOn, setDoneOn] = useState('');
  const [kind, setKind] = useState('');
  const [evidence, setEvidence] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ done: number; refused: string[] } | null>(null);
  const count = String(props.stores.length);
  const submit = async () => {
    setBusy(true);
    setResult(
      await markInstalled(
        props.stores,
        { doneOn, evidenceKind: kind, evidence: evidence.trim() },
        writeLifecycle,
      ),
    );
    setBusy(false);
    props.onDone();
  };
  return (
    <>
      <p>{t('projects.installed.intro')}</p>
      <p className="ui-code">{props.stores.map((s) => s.projectId).join(', ')}</p>
      <Form onSubmit={submit}>
        <TextField
          id="installed-date"
          type="date"
          max={props.today}
          label={t('projects.installed.date')}
          value={doneOn}
          onChange={(e) => {
            setDoneOn(e.currentTarget.value);
          }}
        />
        <SelectField
          id="installed-kind"
          label={t('lifecycle.evidenceKind')}
          value={kind}
          options={[
            { value: '', label: '—' },
            ...KINDS.map((k) => ({ value: k, label: t(`lifecycle.evidenceKind.${k}`) })),
          ]}
          onChange={(e) => {
            setKind(e.currentTarget.value);
          }}
        />
        <TextField
          id="installed-evidence"
          label={t('lifecycle.col.evidence')}
          hint={t('projects.installed.hint')}
          value={evidence}
          onChange={(e) => {
            setEvidence(e.currentTarget.value);
          }}
        />
        <Button
          type="submit"
          disabled={
            busy ||
            props.stores.length === 0 ||
            doneOn === '' ||
            doneOn > props.today ||
            kind === '' ||
            evidence.trim() === ''
          }
        >
          {t('projects.installed.save', { count })}
        </Button>
      </Form>
      {result ? (
        <FormMessage tone={result.refused.length > 0 ? 'error' : 'ok'}>
          {t('projects.installed.done', { count: String(result.done) })}{' '}
          {result.refused.length > 0
            ? t('projects.installed.refused', { stores: result.refused.join(', ') })
            : null}
        </FormMessage>
      ) : null}
    </>
  );
}
