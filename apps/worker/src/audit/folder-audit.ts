// D-46 audit of the existing DingTalk project folders (dry run, SOP-DEL-02 §3–§5, §8): every file below the root is
// matched to an OCS project by the Project ID in its project folder name (CLIENT-CC-CITY-NNN), and its SOP slot is
// read from the L folder number or the S file prefix. The report lists what matched, what could not be placed and
// what does not follow the standard; nothing is written anywhere. A PM reviews it before files are linked in OCS.
import type { WalkedFile } from '../adapters/dingtalk-drive/index.ts';

const PROJECT_ID = /\b([A-Z]{1,8}-[A-Z]{2}-[A-Z]{3}-\d{3})\b/;
const SLOT = /^(0\d|1[01])[_ ]/;

export interface AuditSite {
  readonly id: string;
  readonly projectId: string;
  readonly standard: 'L' | 'S';
}

export interface FolderAudit {
  /** Files placed on a project, with their slot. */
  readonly matched: { siteId: string; projectId: string; fileId: string; name: string; slot: string }[];
  /** Below a project folder, but no slot can be read (S name without NN_, L file outside 00–11). */
  readonly noSlot: { projectId: string; fileId: string; name: string; path: string }[];
  /** A Project ID that OCS does not know. */
  readonly unknownProject: { projectId: string; fileId: string; name: string }[];
  /** Not inside any project folder (client / country level: 00_General and the like). */
  readonly outsideProjects: number;
}

export function auditFolders(files: readonly WalkedFile[], sites: readonly AuditSite[]): FolderAudit {
  const byId = new Map(sites.map((s) => [s.projectId, s]));
  const report: FolderAudit = { matched: [], noSlot: [], unknownProject: [], outsideProjects: 0 };
  let outside = 0;
  for (const f of files) {
    const at = f.folders.findIndex((name) => PROJECT_ID.test(name));
    if (at < 0) {
      outside++;
      continue;
    }
    const projectId = PROJECT_ID.exec(f.folders[at] ?? '')?.[1] ?? '';
    const site = byId.get(projectId);
    if (!site) {
      report.unknownProject.push({ projectId, fileId: f.id, name: f.name });
      continue;
    }
    // L: the first folder below the project folder carries the number; S (or a flat L): the file name does.
    const below = f.folders[at + 1];
    const slot = (below ? SLOT.exec(below)?.[1] : undefined) ?? SLOT.exec(f.name)?.[1];
    if (slot) report.matched.push({ siteId: site.id, projectId, fileId: f.id, name: f.name, slot });
    else
      report.noSlot.push({ projectId, fileId: f.id, name: f.name, path: [...f.folders, f.name].join(' / ') });
  }
  return { ...report, outsideProjects: outside };
}
