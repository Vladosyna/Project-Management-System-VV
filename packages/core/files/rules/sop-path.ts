// SOP-DEL-02 §3–§5 — where a file goes in DingTalk. Reads only ./sop-path.config.ts. Decides; never throws.
// Client → (programme, not used yet) → country → city (L only) → "PROJECT-ID Site name" → L: folder NN_… ; S: flat,
// the file name starts with "NN_". Existing client and country folders keep their names (§3): the worker matches the
// folder it finds before it creates one.
import { sopPathRule } from './sop-path.config.ts';

export interface SopPathInput {
  readonly clientName: string;
  readonly countryCode: string;
  readonly cityName: string;
  readonly projectId: string;
  readonly siteName: string;
  readonly standard: 'L' | 'S';
  readonly sopFolder: string;
  readonly originalName: string;
}

/** §8: no slashes in a name; the rest stays as the person or the client wrote it. */
const clean = (s: string) => s.replace(/[\\/]+/g, '-').trim();

export function sopPath(i: SopPathInput): { folders: string[]; fileName: string } {
  const country = sopPathRule.countries[i.countryCode] ?? i.countryCode;
  const project = `${i.projectId} ${clean(i.siteName)}`;
  const base = [...sopPathRule.root, clean(i.clientName), country];
  const name = clean(i.originalName);
  if (i.standard === 'L') {
    const folder = (sopPathRule.folders as Record<string, string>)[i.sopFolder] ?? i.sopFolder;
    return { folders: [...base, clean(i.cityName), project, folder], fileName: name };
  }
  const prefixed = name.startsWith(`${i.sopFolder}_`) ? name : `${i.sopFolder}_${name}`;
  return { folders: [...base, project], fileName: prefixed };
}
