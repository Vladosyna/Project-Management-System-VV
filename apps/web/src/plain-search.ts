// The router keeps the query string as the browser sent it. TanStack Router's default turns a repeated key into a
// JSON array (`ba_param=a&ba_param=b` → `ba_param=["a","b"]`) and rewrites the address bar, which broke the signed
// OAuth query AI clients pass through sign-in and consent (D-33; 7 Dec: "Could not complete the request").
// No screen reads search params through the router, so plain strings and repeated keys are all it needs.
export type PlainSearch = Record<string, string | string[]>;

export function parsePlainSearch(search: string): PlainSearch {
  const out: PlainSearch = {};
  for (const [key, value] of new URLSearchParams(search)) {
    const prev = out[key];
    out[key] = prev === undefined ? value : [...(Array.isArray(prev) ? prev : [prev]), value];
  }
  return out;
}

export function stringifyPlainSearch(search: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    for (const v of Array.isArray(value) ? value : [value]) {
      if (v !== undefined && v !== null) params.append(key, typeof v === 'string' ? v : JSON.stringify(v));
    }
  }
  const s = params.toString();
  return s ? `?${s}` : '';
}
