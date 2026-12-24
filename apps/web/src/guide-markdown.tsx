// The user guide (docs/guide/*.md) as page elements: headings, paragraphs, lists, tables, pictures, bold, code and links —
// what the guide uses, no more. The text becomes React elements, never HTML, so a chapter cannot bring a script.
import type { ReactNode } from 'react';

export type Block =
  | { readonly kind: 'heading'; readonly level: number; readonly text: string; readonly id: string }
  | { readonly kind: 'paragraph'; readonly text: string }
  | { readonly kind: 'picture'; readonly alt: string; readonly file: string }
  | { readonly kind: 'list'; readonly ordered: boolean; readonly items: readonly string[] }
  | {
      readonly kind: 'table';
      readonly head: readonly string[];
      readonly rows: readonly (readonly string[])[];
    };

/** The anchor of a heading, as GitHub writes it, so the links of the guide work in both places. */
export const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\- ]/gu, '')
    .replaceAll(' ', '-');
const cells = (line: string) =>
  line
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());
const ITEM = /^(-|\d+\.) /;

export function blocksOf(markdown: string): Block[] {
  return markdown
    .replaceAll('\r', '')
    .split(/\n{2,}|\n(?=#)|(?<=^#[^\n]*)\n/m)
    .map((b) => b.trim())
    .filter((b) => b !== '')
    .map((b): Block => {
      const lines = b.split('\n').map((l) => l.trim());
      const [first = '', , ...rest] = lines;
      const heading = /^(#+) (.*)$/.exec(first);
      if (heading) {
        const [, marks = '', text = ''] = heading;
        return { kind: 'heading', level: marks.length, text, id: slug(text) };
      }
      const picture = /^!\[([^\]]*)\]\(img\/([^)]+)\)$/.exec(b);
      if (picture) return { kind: 'picture', alt: picture[1] ?? '', file: picture[2] ?? '' };
      if (first.startsWith('|')) return { kind: 'table', head: cells(first), rows: rest.map(cells) };
      if (ITEM.test(first))
        return {
          kind: 'list',
          ordered: !first.startsWith('-'),
          items: b.split(/\n(?=(?:-|\d+\.) )/).map((i) => i.replace(ITEM, '').replaceAll('\n', ' ')),
        };
      return { kind: 'paragraph', text: lines.join(' ') };
    });
}

type ToLink = (href: string, text: ReactNode, key: number) => ReactNode;
/** `[[Title]]` and `[[Title|words]]` are links of the wiki (D-96): `link` gets `wiki:Title`. */
const INLINE =
  /\[\[([^[\]|\n]+)(?:\|([^[\]\n]+))?\]\]|\*\*(.+?)\*\*|\*(.+?)\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g;
/** Bold, italic, code and links inside a line; `link` decides where a link goes. */
export function inline(text: string, link: ToLink): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    const [all, title, words, bold, italic, code, label, href] = m;
    if (m.index > at) out.push(text.slice(at, m.index));
    if (title !== undefined) out.push(link(`wiki:${title.trim()}`, words ?? title.trim(), m.index));
    else if (bold !== undefined) out.push(<strong key={m.index}>{inline(bold, link)}</strong>);
    else if (italic !== undefined) out.push(<em key={m.index}>{inline(italic, link)}</em>);
    else if (code !== undefined) out.push(<code key={m.index}>{code}</code>);
    else if (label !== undefined && href !== undefined) out.push(link(href, inline(label, link), m.index));
    at = m.index + all.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

export function GuideBlock({
  block: b,
  link,
  picture,
}: {
  readonly block: Block;
  readonly link: ToLink;
  readonly picture: (file: string) => string | undefined;
}) {
  if (b.kind === 'heading') {
    const Tag = b.level === 1 ? 'h1' : b.level === 2 ? 'h2' : 'h3';
    return <Tag id={b.id}>{inline(b.text, link)}</Tag>;
  }
  if (b.kind === 'picture')
    return (
      <figure>
        <a href={picture(b.file)} target="_blank" rel="noreferrer">
          <img src={picture(b.file)} alt={b.alt} loading="lazy" />
        </a>
        <figcaption>{b.alt}</figcaption>
      </figure>
    );
  if (b.kind === 'list') {
    const items = b.items.map((i) => <li key={i}>{inline(i, link)}</li>);
    return b.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
  }
  if (b.kind === 'table')
    return (
      <div className="ocs-guide__scroll">
        <table>
          <thead>
            <tr>
              {b.head.map((c, n) => (
                <th key={n}>{inline(c, link)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.rows.map((r, n) => (
              <tr key={n}>
                {r.map((c, k) => (
                  <td key={k}>{inline(c, link)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  return <p>{inline(b.text, link)}</p>;
}
