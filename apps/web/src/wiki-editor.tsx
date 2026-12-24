// Writing the wiki (D-96): the form of an article with a preview, and its earlier versions with what each one changed.
import { useRef, useState } from 'react';
import { Button, Card, Form, FormMessage, SelectField, TextArea, TextField, useI18n } from '@ocs/ui';
import { installerWrite } from './api.ts';
import { Day } from './day.tsx';
import {
  loadArticle,
  sendPicture,
  WIKI_SECTIONS,
  WikiText,
  type PictureOutcome,
  type WikiArticle,
} from './wiki.tsx';

type Outcome = 'changed' | 'taken' | 'forbidden' | 'invalid' | 'failed';
const NONE: ReadonlySet<string> = new Set();

/** `from`: an earlier version whose text is taken up again. */
export function WikiEditor(props: {
  article: WikiArticle | null;
  title: string;
  from?: WikiArticle['versions'][number];
  onSaved: (title: string) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const { article } = props;
  const start = props.from ?? article;
  const [title, setTitle] = useState(start?.title ?? props.title);
  const [section, setSection] = useState<string>(start?.section ?? 'devices');
  const [model, setModel] = useState(start?.deviceModel ?? '');
  const [body, setBody] = useState(start?.body ?? '');
  const [summary, setSummary] = useState(
    props.from ? t('wiki.backTo', { version: String(props.from.version) }) : '',
  );
  const [preview, setPreview] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const files = useRef<HTMLInputElement>(null);
  /** Where the pictures go: the place in the text the writer was last at; the end before that. */
  const place = useRef<number | null>(null);
  const [sending, setSending] = useState(false);
  const [pictureFailed, setPictureFailed] = useState<PictureOutcome | null>(null);
  const addPictures = async (chosen: readonly File[]) => {
    setSending(true);
    setPictureFailed(null);
    let lines = '';
    for (const file of chosen) {
      const r = await sendPicture(file).catch(() => ({ failed: 'failed' as const }));
      if ('failed' in r) {
        setPictureFailed(r.failed);
        break;
      }
      lines += `\n\n${r.line}\n\n`;
    }
    const at = place.current;
    setBody((text) => text.slice(0, at ?? text.length) + lines + text.slice(at ?? text.length));
    if (at !== null) place.current = at + lines.length;
    setSending(false);
  };
  const same =
    article !== null &&
    article.title === title.trim() &&
    article.section === section &&
    (article.deviceModel ?? '') === model.trim() &&
    article.body === body.trim();
  const save = async () => {
    const r = await installerWrite('wiki', {
      ...(article ? { articleId: article.id, basedOn: article.version, summary } : {}),
      ...(model.trim() ? { deviceModel: model } : {}),
      ...{ title, section, body },
    }).catch(() => 'failed' as const);
    if (r === 'ok') {
      props.onSaved(title.trim());
      return;
    }
    if (r !== 'conflict') {
      setOutcome(r === 'rule' ? 'invalid' : r);
      return;
    }
    // Two reasons for a refusal: somebody saved this article meanwhile, or another one has the title.
    const now = article ? await loadArticle(article.title).catch(() => 'missing' as const) : null;
    const taken = now === null || (now !== 'missing' && now.version === article?.version);
    setOutcome(taken ? 'taken' : 'changed');
  };
  return (
    <Card>
      {outcome ? <FormMessage tone="error">{t(`wiki.outcome.${outcome}`)}</FormMessage> : null}
      <Form onSubmit={save}>
        <TextField
          id="wiki-title"
          label={t('wiki.name')}
          maxLength={120}
          value={title}
          onChange={(e) => {
            setTitle(e.currentTarget.value);
          }}
        />
        <SelectField
          id="wiki-section"
          label={t('wiki.section')}
          value={section}
          options={WIKI_SECTIONS.map((s) => ({ value: s, label: t(`wiki.section.${s}`) }))}
          onChange={(e) => {
            setSection(e.currentTarget.value);
          }}
        />
        <TextField
          id="wiki-model"
          label={t('wiki.model')}
          value={model}
          onChange={(e) => {
            setModel(e.currentTarget.value);
          }}
        />
        <p className="ocs-muted">{t('wiki.how')}</p>
        {preview ? (
          <article className="ocs-wiki__preview">
            <WikiText body={body} missing={NONE} />
          </article>
        ) : (
          <TextArea
            id="wiki-body"
            label={t('wiki.body')}
            rows={20}
            value={body}
            onChange={(e) => {
              setBody(e.currentTarget.value);
            }}
            onSelect={(e) => {
              place.current = e.currentTarget.selectionStart;
            }}
            onPaste={(e) => {
              const pasted = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
              if (pasted.length === 0) return;
              e.preventDefault();
              void addPictures(pasted);
            }}
          />
        )}
        {article ? (
          <TextField
            id="wiki-summary"
            label={t('wiki.summary')}
            value={summary}
            onChange={(e) => {
              setSummary(e.currentTarget.value);
            }}
          />
        ) : null}
        <input
          ref={files}
          type="file"
          multiple
          hidden
          accept="image/jpeg,image/png"
          aria-label={t('wiki.picture')}
          onChange={(e) => {
            const chosen = [...(e.currentTarget.files ?? [])];
            e.currentTarget.value = ''; // the same file can be chosen again after a failure
            if (chosen.length > 0) void addPictures(chosen);
          }}
        />
        {pictureFailed ? <FormMessage tone="error">{t(`wiki.picture.${pictureFailed}`)}</FormMessage> : null}
        <div className="ocs-row">
          <Button
            type="submit"
            variant="primary"
            disabled={
              same ||
              sending ||
              title.trim().length < 2 ||
              !body.trim() ||
              (article !== null && summary.trim().length < 3)
            }
          >
            {t('wiki.save')}
          </Button>
          <Button
            onClick={() => {
              setPreview(!preview);
            }}
          >
            {t(preview ? 'wiki.write' : 'wiki.preview')}
          </Button>
          {preview ? null : (
            <Button disabled={sending} onClick={() => files.current?.click()}>
              {t(sending ? 'wiki.picture.sending' : 'wiki.picture')}
            </Button>
          )}
          <Button variant="quiet" onClick={props.onCancel}>
            {t('wiki.cancel')}
          </Button>
        </div>
      </Form>
    </Card>
  );
}

/** The lines a version took out and put in, in their order (longest common sequence). */
export function changedLines(before: string, after: string): { gone: boolean; line: string }[] {
  const [a, b] = [before.split('\n'), after.split('\n')];
  const common = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  const at = (i: number, k: number) => common[i]?.[k] ?? 0;
  for (let i = a.length - 1; i >= 0; i--)
    for (let k = b.length - 1; k >= 0; k--)
      (common[i] ?? [])[k] = a[i] === b[k] ? at(i + 1, k + 1) + 1 : Math.max(at(i + 1, k), at(i, k + 1));
  const out: { gone: boolean; line: string }[] = [];
  let [i, k] = [0, 0];
  while (i < a.length || k < b.length) {
    if (i < a.length && k < b.length && a[i] === b[k]) [i, k] = [i + 1, k + 1];
    else if (k >= b.length || (i < a.length && at(i + 1, k) >= at(i, k + 1)))
      out.push({ gone: true, line: a[i++] ?? '' });
    else out.push({ gone: false, line: b[k++] ?? '' });
  }
  return out.filter((l) => l.line.trim() !== '');
}

export function WikiHistory(props: {
  article: WikiArticle;
  /** Left out for a reader who may not write. */
  onRestore?: (version: WikiArticle['versions'][number]) => void;
  onArchived: () => void;
}) {
  const { t } = useI18n();
  const { id, versions, version: current } = props.article;
  const [reason, setReason] = useState('');
  const [failed, setFailed] = useState(false);
  const archive = async () => {
    const r = await installerWrite(`wiki/${id}/archive`, { reason }).catch(() => 'failed' as const);
    if (r === 'ok') props.onArchived();
    else setFailed(true);
  };
  return (
    <Card>
      <h2>{t('wiki.history')}</h2>
      <ul className="ocs-lines ocs-wiki__history">
        {versions.map((v, n) => {
          const before = versions[n + 1];
          return (
            <li key={v.version}>
              <strong>{t('wiki.version', { version: String(v.version) })}</strong> <Day on={v.savedAt} />,{' '}
              {v.savedBy ?? '—'}: {v.summary ?? t('wiki.first')}
              {before && before.title !== v.title ? ` (${before.title} → ${v.title})` : null}
              <details>
                <summary>{t(before ? 'wiki.whatChanged' : 'wiki.firstText')}</summary>
                {changedLines(before?.body ?? '', v.body).map((l, k) =>
                  l.gone ? <del key={k}>{l.line}</del> : <ins key={k}>{l.line}</ins>,
                )}
                {props.onRestore && v.version !== current ? (
                  <Button
                    onClick={() => {
                      props.onRestore?.(v);
                    }}
                  >
                    {t('wiki.restore')}
                  </Button>
                ) : null}
              </details>
            </li>
          );
        })}
      </ul>
      {props.onRestore ? (
        <details>
          <summary>{t('wiki.archive')}</summary>
          {failed ? <FormMessage tone="error">{t('wiki.outcome.failed')}</FormMessage> : null}
          <Form onSubmit={archive}>
            <TextField
              id="wiki-archive"
              label={t('wiki.archiveWhy')}
              value={reason}
              onChange={(e) => {
                setReason(e.currentTarget.value);
              }}
            />
            <Button type="submit" variant="danger" disabled={reason.trim().length < 3}>
              {t('wiki.archive')}
            </Button>
          </Form>
        </details>
      ) : null}
    </Card>
  );
}
