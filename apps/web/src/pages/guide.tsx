// The user guide inside OCS (Vlad, 24 Dec, for the time being): the chapters of docs/guide with their pictures, built into the
// app, so the guide on the server is always the one of the running version. Invented stores only. To take it away: its line
// in NAV and its two routes (routes.tsx), this page and guide-markdown.tsx.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { usePageTitle, useI18n } from '@ocs/ui';
import { blocksOf, GuideBlock } from '../guide-markdown.tsx';

const TEXTS = import.meta.glob<string>('../../../../docs/guide/*.md', { query: '?raw', import: 'default' });
// Vite reads these options from the source text: written with a spread they are ignored and no picture loads.
const PICTURES = import.meta.glob<string>('../../../../docs/guide/img/*.jpg', {
  query: '?url',
  import: 'default',
  eager: true,
});
const CONTENTS = 'user-guide';
const nameOf = (path: string) => path.replace(/^.*\/|\.md$/g, '');
const CHAPTERS = Object.keys(TEXTS)
  .map(nameOf)
  .filter((n) => n !== CONTENTS)
  .sort();
/** "02-store-journey" → "2. Store journey": the title until the chapter is open. */
const titleOf = (name: string) => {
  const [n = '', ...words] = name.split('-');
  const title = words.join(' ').replace(/\bai\b/, 'AI');
  return `${String(Number(n))}. ${title.charAt(0).toUpperCase()}${title.slice(1)}`;
};
const picture = (file: string) => PICTURES[`../../../../docs/guide/img/${file}`];

function toLink(href: string, text: ReactNode, key: number) {
  const [file = '', hash] = href.split('#');
  if (href.startsWith('https://') || href.startsWith('http://'))
    return (
      <a key={key} href={href} target="_blank" rel="noreferrer">
        {text}
      </a>
    );
  return (
    <Link key={key} to="/guide/$chapter" params={{ chapter: nameOf(file) || CONTENTS }} hash={hash ?? ''}>
      {text}
    </Link>
  );
}

export function GuidePage({ chapter }: { readonly chapter?: string }) {
  const { t } = useI18n();
  const current = chapter !== undefined && CHAPTERS.includes(chapter) ? chapter : CONTENTS;
  usePageTitle(current === CONTENTS ? t('nav.guide') : titleOf(current));
  const [shown, setShown] = useState<{ chapter: string; text: string } | null>(null);
  useEffect(() => {
    let wanted = true;
    void TEXTS[`../../../../docs/guide/${current}.md`]?.().then((text) => {
      // How the guide is kept is for its writers.
      if (wanted)
        setShown({ chapter: current, text: text.split('\n## Keeping this guide current')[0] ?? '' });
    });
    return () => {
      wanted = false;
    };
  }, [current]);
  // The text comes after the address: the heading a link names is there only now.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (shown && id) document.getElementById(id)?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [shown]);
  const blocks = useMemo(() => blocksOf(shown?.text ?? ''), [shown]);
  const entry = (name: string, title: string) => (
    <li key={name}>
      <Link
        to="/guide/$chapter"
        params={{ chapter: name }}
        aria-current={name === current ? 'page' : undefined}
      >
        {title}
      </Link>
    </li>
  );
  return (
    <div className="ocs-guide">
      <nav aria-label={t('guide.chapters')}>
        <ul>
          {entry(CONTENTS, t('guide.contents'))}
          {CHAPTERS.map((c) => entry(c, titleOf(c)))}
        </ul>
      </nav>
      <article lang="en">
        {shown?.chapter === current ? (
          blocks.map((b, n) => <GuideBlock key={n} block={b} link={toLink} picture={picture} />)
        ) : (
          <p>{t('common.loading')}</p>
        )}
      </article>
    </div>
  );
}
