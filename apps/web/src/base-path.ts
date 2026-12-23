// Sub-path deployment (e.g. https://valet.vion-cloud.com/ocs).
//
// Vite's BASE_URL carries the mount path at build time (`OCS_WEB_BASE=/ocs/`). Screens call the API with
// absolute paths (/api/..., /mcp, /.well-known/...) in ~120 places, so the prefix is applied in one place:
// a thin wrapper around fetch, plus the same helper for the auth client. Served from the root, BASE_PATH is
// empty and every path is returned unchanged — the behaviour of the pilot image is untouched.
export const BASE_PATH = import.meta.env.BASE_URL.replace(/\/+$/, '');

const PREFIXED = ['/api', '/mcp', '/.well-known'];

/** Prefixes a same-origin path that the API serves; anything else (assets, external URLs) is left alone. */
export function withBase(path: string): string {
  if (BASE_PATH === '') return path;
  const hit = PREFIXED.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`));
  return hit ? `${BASE_PATH}${path}` : path;
}

/** The address of an OCS page for a plain link or a full page load. Inside the router use <Link>, which adds it itself. */
export const pageHref = (path: string): string => `${BASE_PATH}${path}`;

/**
 * Installs the prefix for every fetch the app makes. No-op at the root. Request objects are rewritten to a
 * URL because their path cannot be edited; everything else passes through untouched.
 */
export function installBasePath(): void {
  if (BASE_PATH === '') return;
  const original = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string') return original(withBase(input), init);
    if (input instanceof URL)
      return original(new URL(withBase(input.pathname) + input.search, input.origin), init);
    if (input instanceof Request) {
      const url = new URL(input.url);
      if (url.origin === window.location.origin) {
        return original(new Request(new URL(withBase(url.pathname) + url.search, url.origin), input), init);
      }
    }
    return original(input, init);
  };
}
