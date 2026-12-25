// Security review (25 Dec): any AI client may register itself (D-33, RFC 7591) under any name, "Claude" included.
// The name proves nothing; the address the access goes to does. The consent page shows it and warns when it is a
// web site OCS does not know.

/** The AI services people connect OCS to from the browser. */
const KNOWN_HOSTS = ['claude.ai', 'claude.com', 'chatgpt.com', 'chat.openai.com'];

export type RedirectKind = 'local' | 'known' | 'unknown';

export interface RedirectTarget {
  readonly kind: RedirectKind;
  /** The host the access goes to; empty for an app on the person's own computer. */
  readonly host: string;
}

export function redirectTarget(redirectUri: string | null): RedirectTarget | null {
  if (!redirectUri) return null;
  let url: URL;
  try {
    url = new URL(redirectUri);
  } catch {
    return { kind: 'unknown', host: redirectUri.slice(0, 80) };
  }
  // RFC 8252: desktop agents call back on loopback http or on their own scheme (cursor://, vscode://).
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (loopback || (url.protocol !== 'https:' && url.protocol !== 'http:')) return { kind: 'local', host: '' };
  const host = url.hostname.toLowerCase();
  const known = KNOWN_HOSTS.some((k) => host === k || host.endsWith(`.${k}`));
  return { kind: known ? 'known' : 'unknown', host };
}
