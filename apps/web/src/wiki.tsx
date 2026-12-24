// The wiki (D-96): its addresses, its texts from the API, and Markdown with [[Title]] links as page elements, never HTML.
import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { withBase } from './base-path.ts';
import { blocksOf, GuideBlock, inline, type Block } from './guide-markdown.tsx';

export const WIKI_SECTIONS = ['devices', 'platform', 'installation', 'processes', 'countries'] as const;
export interface WikiEntry {
  readonly id: string;
  readonly title: string;
  readonly version: number;
  readonly section: (typeof WIKI_SECTIONS)[number];
  readonly deviceModel: string | null;
  readonly savedAt: string;
  readonly savedBy: string | null;
}
export interface WikiList {
  readonly articles: readonly (WikiEntry & { readonly found: string | null })[];
  readonly wanted: readonly { readonly title: string; readonly from: readonly string[] }[];
}
export interface WikiArticle extends WikiEntry {
  readonly body: string;
  readonly links: readonly { readonly title: string; readonly articleId: string | null }[];
  readonly linkedFrom: readonly { readonly id: string; readonly title: string }[];
  readonly versions: readonly (Omit<WikiEntry, 'id'> & {
    readonly body: string;
    readonly summary: string | null;
  })[];
}

async function read<T>(path: string): Promise<T | 'missing'> {
  const res = await fetch(`/api/${path}`, { credentials: 'same-origin' });
  if (res.status === 404) return 'missing';
  if (!res.ok) throw new Error(`GET ${path} → ${String(res.status)}`);
  return (await res.json()) as T;
}
export const loadWiki = (search: string) => read<WikiList>(`wiki?search=${encodeURIComponent(search)}`);
export const loadArticle = (title: string) =>
  read<WikiArticle>(`wiki/article?title=${encodeURIComponent(title)}`);

/** An article by its title, as a link names it; one nobody has written yet stands out and opens the page to write it. */
export function WikiLink(props: { title: string; missing?: boolean; children?: ReactNode }) {
  return (
    <Link
      to="/knowledge/w/$title"
      params={{ title: props.title }}
      {...(props.missing ? { className: 'ocs-wiki__missing' } : {})}
    >
      {props.children ?? props.title}
    </Link>
  );
}

/** People write a list, a table or a picture right under its line, and bullets with a star; the guide's Markdown wants neither. */
export const wikiBlocks = (body: string): Block[] =>
  blocksOf(
    body
      .replaceAll('\r', '')
      .replace(/^\* /gm, '- ')
      .replace(/^(!\[[^\]\n]*\]\(img\/[^)\n]+\))$/gm, '\n$1\n')
      .replace(/^(?!- |\d+\. |\||#)(\S.*)\n(?=- |\d+\. |\|)/gm, '$1\n\n'),
  );

/** A picture is named by its id in OCS (knowledge.picture.add); any other address shows nothing. */
const pictureAt = (id: string) =>
  /^[0-9a-f-]{36}$/.exec(id) ? withBase(`/api/wiki/pictures/${id}`) : undefined;
const PICTURE_OUTCOME = {
  403: 'forbidden',
  413: 'tooBig',
  415: 'type',
  503: 'off',
} as const;
export type PictureOutcome = (typeof PICTURE_OUTCOME)[keyof typeof PICTURE_OUTCOME] | 'failed';
/** The line that shows the new picture, or why there is none. */
export async function sendPicture(file: File): Promise<{ line: string } | { failed: PictureOutcome }> {
  const body = new FormData();
  body.set('file', file);
  const res = await fetch('/api/wiki/pictures', { method: 'POST', credentials: 'same-origin', body });
  if (res.status !== 201)
    return {
      failed:
        res.status in PICTURE_OUTCOME
          ? PICTURE_OUTCOME[res.status as keyof typeof PICTURE_OUTCOME]
          : 'failed',
    };
  const { id } = (await res.json()) as { id: string };
  return { line: `![${file.name.replace(/\.[^.]*$/, '').replace(/[[\]]/g, '')}](img/${id})` };
}

const plain = (_href: string, text: ReactNode) => text;
export function WikiText({ body, missing }: { body: string; missing: ReadonlySet<string> }) {
  const link = (href: string, text: ReactNode, key: number) => {
    if (href.startsWith('wiki:')) {
      const title = href.slice('wiki:'.length);
      return (
        <WikiLink key={key} title={title} missing={missing.has(title.toLowerCase())}>
          {text}
        </WikiLink>
      );
    }
    // Anything but a web address stays plain text.
    return href.startsWith('https://') || href.startsWith('http://') ? (
      <a key={key} href={href} target="_blank" rel="noreferrer">
        {text}
      </a>
    ) : (
      text
    );
  };
  return wikiBlocks(body).map((b, n) => (
    // The title of the page is its only first-level heading.
    <GuideBlock
      key={n}
      block={b.kind === 'heading' && b.level === 1 ? { ...b, level: 2 } : b}
      link={link}
      picture={pictureAt}
    />
  ));
}

/** The contents of an article: its headings, when there is something to choose from. */
export function WikiContents({ body, label }: { body: string; label: string }) {
  const heads = wikiBlocks(body).flatMap((b) => (b.kind === 'heading' ? [b] : []));
  if (heads.length < 2) return null;
  return (
    <nav aria-label={label}>
      <strong>{label}</strong>
      <ul>
        {heads.map((h, n) => (
          <li key={n}>
            <a href={`#${h.id}`} data-level={h.level}>
              {inline(h.text, plain)}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
