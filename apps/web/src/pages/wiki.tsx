// /knowledge — the internal wiki (D-96): its contents by section with search, and /knowledge/w/$title — one article with
// links to others, its contents, what links here, and what R&D answered about its device (D-34 C9). Staff only.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Button, LoadFailed, PageHeader, StatusChip, TextField, useI18n } from '@ocs/ui';
import { loadCapabilities, type Capability } from '../api.ts';
import { Day } from '../day.tsx';
import {
  loadArticle,
  loadWiki,
  WIKI_SECTIONS,
  WikiContents,
  WikiLink,
  WikiText,
  type WikiArticle,
  type WikiList,
} from '../wiki.tsx';
import { CAPABILITY_TONE } from './knowledge.tsx';
import { WikiEditor, WikiHistory } from '../wiki-editor.tsx';

function useOpenArticle() {
  const navigate = useNavigate();
  return (title: string) => void navigate({ to: '/knowledge/w/$title', params: { title } });
}

export function WikiPage({ canWrite }: { canWrite: boolean }) {
  const { t } = useI18n();
  const open = useOpenArticle();
  const [writing, setWriting] = useState(false);
  const [search, setSearch] = useState('');
  const [list, setList] = useState<WikiList | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  const words = search.trim();
  useEffect(() => {
    let wanted = true;
    // A short wait, so that a word typed letter by letter is one question.
    const timer = setTimeout(
      () => {
        loadWiki(words).then(
          (r) => {
            if (wanted) setList(r === 'missing' ? 'failed' : r);
          },
          () => {
            if (wanted) setList('failed');
          },
        );
      },
      words ? 250 : 0,
    );
    return () => {
      wanted = false;
      clearTimeout(timer);
    };
  }, [words, version]);
  const entry = (a: WikiList['articles'][number]) => (
    <li key={a.id}>
      <WikiLink title={a.title} />
      {words && a.found ? <div className="ocs-muted">{a.found}</div> : null}
    </li>
  );
  if (writing)
    return (
      <>
        <PageHeader eyebrow={t('nav.knowledge')} title={t('wiki.new')} />
        <WikiEditor
          article={null}
          title=""
          onSaved={open}
          onCancel={() => {
            setWriting(false);
          }}
        />
      </>
    );
  return (
    <>
      <PageHeader
        eyebrow=""
        title={t('nav.knowledge')}
        actions={
          canWrite ? (
            <Button
              variant="primary"
              onClick={() => {
                setWriting(true);
              }}
            >
              {t('wiki.new')}
            </Button>
          ) : null
        }
      />
      <TextField
        id="wiki-search"
        label={t('wiki.search')}
        value={search}
        onChange={(e) => {
          setSearch(e.currentTarget.value);
        }}
      />
      <p>
        <Link to="/capabilities">{t('knowledge.title')}</Link>
      </p>
      {list === null ? <p>{t('common.loading')}</p> : null}
      {list === 'failed' ? (
        <LoadFailed
          onRetry={() => {
            setVersion((n) => n + 1);
          }}
        />
      ) : null}
      {list !== null && list !== 'failed' ? (
        <div className="ocs-wiki__sections">
          {words ? (
            <section>
              <h2>{t('wiki.found', { count: String(list.articles.length) })}</h2>
              <ul className="ocs-lines">{list.articles.map(entry)}</ul>
            </section>
          ) : (
            WIKI_SECTIONS.map((s) => {
              const own = list.articles.filter((a) => a.section === s);
              return (
                <section key={s}>
                  <h2>{t(`wiki.section.${s}`)}</h2>
                  {own.length > 0 ? (
                    <ul className="ocs-lines">{own.map(entry)}</ul>
                  ) : (
                    <p className="ocs-muted">{t('wiki.empty')}</p>
                  )}
                </section>
              );
            })
          )}
          {!words && list.wanted.length > 0 ? (
            <section>
              <h2>{t('wiki.wanted')}</h2>
              <ul className="ocs-lines">
                {list.wanted.map((w) => (
                  <li key={w.title}>
                    <WikiLink title={w.title} missing />
                    <div className="ocs-muted">{t('wiki.wantedFrom', { titles: w.from.join(', ') })}</div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/** What R&D answered about the device of the article; a role that does not see the list sees nothing here. */
function Answers({ model }: { model: string }) {
  const { t } = useI18n();
  const [rows, setRows] = useState<readonly Capability[]>([]);
  useEffect(() => {
    loadCapabilities().then(
      (r) => {
        setRows(r === 'forbidden' ? [] : r.filter((c) => c.model.toLowerCase() === model.toLowerCase()));
      },
      () => {
        setRows([]);
      },
    );
  }, [model]);
  if (rows.length === 0) return null;
  return (
    <>
      <h2>{t('knowledge.title')}</h2>
      <ul className="ocs-lines">
        {rows.map((r) => (
          <li key={r.id}>
            {r.feature}{' '}
            <StatusChip tone={CAPABILITY_TONE[r.status]}>{t(`knowledge.status.${r.status}`)}</StatusChip>{' '}
            <span className="ocs-muted">
              {[r.firmware, r.algorithmVersion, r.countryCode, r.note].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

type Mode = 'read' | 'write' | 'history' | WikiArticle['versions'][number];

export function WikiArticlePage({ title, canWrite }: { readonly title: string; canWrite: boolean }) {
  const { t } = useI18n();
  const open = useOpenArticle();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('read');
  const [shown, setShown] = useState<{ title: string; article: WikiArticle | 'missing' | 'failed' } | null>(
    null,
  );
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let wanted = true;
    const show = (article: WikiArticle | 'missing' | 'failed') => {
      if (wanted) setShown({ title, article });
    };
    loadArticle(title).then(show, () => {
      show('failed');
    });
    return () => {
      wanted = false;
    };
  }, [title, version]);
  const a = shown?.title === title ? shown.article : null;
  const article = typeof a === 'object' ? a : null;
  const name = article?.title ?? title;
  return (
    <>
      <p>
        <Link to="/knowledge">{t('nav.knowledge')}</Link>
      </p>
      <PageHeader
        eyebrow={article ? t(`wiki.section.${article.section}`) : t('nav.knowledge')}
        title={name}
        actions={
          mode === 'read' || mode === 'history' ? (
            <>
              {canWrite && (article ?? a === 'missing') ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    setMode('write');
                  }}
                >
                  {t(article ? 'wiki.edit' : 'wiki.writeIt')}
                </Button>
              ) : null}
              {article ? (
                <Button
                  onClick={() => {
                    setMode(mode === 'read' ? 'history' : 'read');
                  }}
                >
                  {t(mode === 'read' ? 'wiki.history' : 'wiki.read')}
                </Button>
              ) : null}
            </>
          ) : null
        }
      />
      {a === null ? <p>{t('common.loading')}</p> : null}
      {a === 'missing' && mode === 'read' ? <p>{t('wiki.missing')}</p> : null}
      {a === 'failed' ? (
        <LoadFailed
          onRetry={() => {
            setVersion((n) => n + 1);
          }}
        />
      ) : null}
      {mode === 'read' || mode === 'history' ? null : (
        <WikiEditor
          article={article}
          title={title}
          {...(mode === 'write' ? {} : { from: mode })}
          onSaved={(saved) => {
            setMode('read');
            if (saved === title) setVersion((n) => n + 1);
            else open(saved);
          }}
          onCancel={() => {
            setMode('read');
          }}
        />
      )}
      {article && mode === 'history' ? (
        <WikiHistory
          article={article}
          {...(canWrite ? { onRestore: setMode } : {})}
          onArchived={() => void navigate({ to: '/knowledge' })}
        />
      ) : null}
      {article && mode === 'read' ? (
        <div className="ocs-guide">
          <WikiContents body={article.body} label={t('wiki.contents')} />
          <article className="ocs-wiki__text">
            <WikiText
              body={article.body}
              missing={new Set(article.links.filter((l) => !l.articleId).map((l) => l.title.toLowerCase()))}
            />
            {article.deviceModel ? <Answers model={article.deviceModel} /> : null}
            {article.linkedFrom.length > 0 ? (
              <>
                <h2>{t('wiki.linkedFrom')}</h2>
                <ul className="ocs-lines">
                  {article.linkedFrom.map((l) => (
                    <li key={l.id}>
                      <WikiLink title={l.title} />
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <p className="ocs-muted">
              {t('wiki.saved', { version: String(article.version), name: article.savedBy ?? '—' })}{' '}
              <Day on={article.savedAt} />
            </p>
          </article>
        </div>
      ) : null}
    </>
  );
}
