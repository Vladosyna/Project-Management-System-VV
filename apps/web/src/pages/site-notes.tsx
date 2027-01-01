// Project notes block (D-57 (2), Vlad 1 Dec): the current information at hand on a project, above the overview tiles.
// Add a note, edit it (every save is kept: "History"), mark it "Shown to the client", archive it. Each save also shows
// in the timeline in time order. The API decides who may write; a client sees only notes shown to it. i18n keys only.
import { useCallback, useEffect, useState } from 'react';
import { Button, CheckboxGroup, Form, FormMessage, TextArea, useI18n } from '@ocs/ui';
import { archiveNote, loadNotes, saveNote, type ProjectNote } from '../api.ts';
import { dayLabel } from '../dates.ts';
import { useLatest } from '../latest.ts';

type Outcome = 'forbidden' | 'invalid' | 'failed';
const SHOWN = 'client';

function NoteEditor(props: {
  id: string;
  initial?: ProjectNote;
  onSave: (body: string, visibility: 'internal' | 'client') => Promise<void>;
  onCancel?: () => void;
}) {
  const { t } = useI18n();
  const [body, setBody] = useState(props.initial?.body ?? '');
  const [shown, setShown] = useState<string[]>(props.initial?.visibility === 'client' ? [SHOWN] : []);
  return (
    <Form
      onSubmit={async () => {
        await props.onSave(body, shown.includes(SHOWN) ? 'client' : 'internal');
        if (!props.initial) {
          setBody('');
          setShown([]);
        }
      }}
    >
      <TextArea
        id={props.id}
        label={t(props.initial ? 'notes.edit' : 'notes.new')}
        value={body}
        required
        onChange={(e) => {
          setBody(e.currentTarget.value);
        }}
      />
      <CheckboxGroup
        legend={t('notes.audience')}
        options={[{ id: SHOWN, label: t('notes.showToClient') }]}
        value={shown}
        onChange={setShown}
      />
      <div>
        <Button type="submit" disabled={body.trim() === ''}>
          {t('notes.save')}
        </Button>{' '}
        {props.onCancel ? (
          <Button type="button" onClick={props.onCancel}>
            {t('notes.cancel')}
          </Button>
        ) : null}
      </div>
    </Form>
  );
}

export function SiteNotes(props: { siteId: string; onChange?: () => void }) {
  const { t, language } = useI18n();
  const [notes, setNotes] = useState<ProjectNote[] | 'forbidden' | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const latest = useLatest();
  const reload = useCallback(() => {
    latest(loadNotes(props.siteId)).then(
      (n) => {
        setNotes(n ?? 'forbidden');
      },
      () => {
        setNotes([]);
      },
    );
  }, [latest, props.siteId]);
  useEffect(reload, [reload]);

  const run = async (write: () => Promise<'ok' | 'forbidden' | 'invalid'>) => {
    setOutcome(null);
    try {
      const r = await write();
      if (r !== 'ok') {
        setOutcome(r);
        return;
      }
      setEditing(null);
      setAdding(false);
      reload();
      props.onChange?.();
    } catch {
      setOutcome('failed');
    }
  };

  if (notes === null) return <p>{t('common.loading')}</p>;
  if (notes === 'forbidden') return null;
  return (
    <div className="ocs-stack">
      {notes.length === 0 ? <p>{t('notes.empty')}</p> : null}
      <ul className="ocs-board__list">
        {notes.map((n) => (
          <li key={n.id} className="ocs-board__card">
            {editing === n.id ? (
              <NoteEditor
                id={`note-${n.id}`}
                initial={n}
                onSave={(body, visibility) =>
                  run(() => saveNote(props.siteId, { noteId: n.id, body, visibility }))
                }
                onCancel={() => {
                  setEditing(null);
                }}
              />
            ) : (
              <>
                <div className="ocs-board__title">{n.body}</div>
                <div className="ocs-board__meta">
                  {t('notes.updated', { date: dayLabel(n.updatedAt.slice(0, 10), language) })}{' '}
                  {n.visibility === 'client' ? <span className="ocs-chip">{t('notes.shown')}</span> : null}
                </div>
                <div>
                  <Button
                    size="sm"
                    variant="quiet"
                    type="button"
                    onClick={() => {
                      setEditing(n.id);
                    }}
                  >
                    {t('notes.editButton')}
                  </Button>{' '}
                  <Button
                    size="sm"
                    variant="quiet"
                    type="button"
                    onClick={() => {
                      void run(() => archiveNote(n.id));
                    }}
                  >
                    {t('notes.archive')}
                  </Button>
                </div>
                {n.history.length > 1 ? (
                  <details>
                    <summary>{t('notes.history', { count: String(n.history.length) })}</summary>
                    <ul>
                      {n.history.map((h) => (
                        <li key={h.at}>
                          {h.at.slice(0, 16).replace('T', ' ')} · {h.body}
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </>
            )}
          </li>
        ))}
      </ul>
      {adding ? (
        <NoteEditor
          id="note-new"
          onSave={(body, visibility) => run(() => saveNote(props.siteId, { body, visibility }))}
          onCancel={() => {
            setAdding(false);
          }}
        />
      ) : (
        <div>
          <Button
            size="sm"
            onClick={() => {
              setAdding(true);
            }}
          >
            {t('notes.add')}
          </Button>
        </div>
      )}
      {outcome ? <FormMessage tone="error">{t(`notes.${outcome}`)}</FormMessage> : null}
    </div>
  );
}
