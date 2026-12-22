// UX audit (22 Dec), item 1: a server error must never read as "nothing to do". A page that joins several lists loads
// each through here: what the role may not read (403) is simply left out, any other error marks the page incomplete.
export interface Part<T> {
  readonly value: T;
  readonly failed: boolean;
}

export async function loadPart<T>(load: Promise<T | null | undefined>, empty: T): Promise<Part<T>> {
  try {
    return { value: (await load) ?? empty, failed: false };
  } catch (e) {
    const notAllowed = e instanceof Error && e.message.endsWith('→ 403');
    return { value: empty, failed: !notAllowed };
  }
}
