// /knowledge — the internal wiki (D-96): its contents by section with search, and /knowledge/w/$title — one article with
// links to others, its contents and what links here. Staff only.
import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { LoadFailed, PageHeader, TextField, useI18n } from '@ocs/ui';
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

export function WikiPage() {
  const { t } = useI18n();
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
  return (
    <>
      <PageHeader eyebrow={t('nav.knowledge')} title={t('nav.knowledge')} />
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

export function WikiArticlePage({ title }: { readonly title: string }) {
  const { t } = useI18n();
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
      />
      {a === null ? <p>{t('common.loading')}</p> : null}
      {a === 'missing' ? <p>{t('wiki.missing')}</p> : null}
      {a === 'failed' ? (
        <LoadFailed
          onRetry={() => {
            setVersion((n) => n + 1);
          }}
        />
      ) : null}
      {article ? (
        <div className="ocs-guide">
          <WikiContents body={article.body} label={t('wiki.contents')} />
          <article className="ocs-wiki__text">
            <WikiText
              body={article.body}
              missing={new Set(article.links.filter((l) => !l.articleId).map((l) => l.title.toLowerCase()))}
            />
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
