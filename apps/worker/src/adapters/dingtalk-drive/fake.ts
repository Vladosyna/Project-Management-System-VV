// In-memory DingTalk Drive for tests and local runs (ocs-integration §1). Same contract as the real client.
import type { DingtalkDrive, DriveEntry, DriveUpload } from './port.ts';
import { DriveError } from './port.ts';

interface Node extends DriveEntry {
  readonly parent: string | null;
  version: number;
  size: number;
}

export function fakeDingtalkDrive(options: { failUploads?: number } = {}) {
  const nodes = new Map<string, Node>([
    ['root', { id: 'root', name: '', type: 'folder', parent: null, version: 1, size: 0 }],
  ]);
  let next = 1;
  let failing = options.failUploads ?? 0;
  const children = (id: string) => [...nodes.values()].filter((n) => n.parent === id);
  const drive: DingtalkDrive = {
    root: () => Promise.resolve('root'),
    list: (folderId) => {
      if (nodes.get(folderId)?.type !== 'folder') return Promise.reject(new DriveError('no such folder'));
      return Promise.resolve(children(folderId).map(({ id, name, type }) => ({ id, name, type })));
    },
    createFolder: (parentId, name) => {
      const n: Node = {
        id: `f${String(next++)}`,
        name,
        type: 'folder',
        parent: parentId,
        version: 1,
        size: 0,
      };
      nodes.set(n.id, n);
      return Promise.resolve({ id: n.id, name, type: 'folder' });
    },
    upload: (folderId, name, data): Promise<DriveUpload> => {
      if (failing > 0) {
        failing--;
        return Promise.reject(new DriveError('upload failed'));
      }
      const existing = children(folderId).find((c) => c.type === 'file' && c.name === name);
      const n = existing ?? {
        id: `d${String(next++)}`,
        name,
        type: 'file' as const,
        parent: folderId,
        version: 0,
        size: 0,
      };
      n.version += 1;
      n.size = data.byteLength;
      nodes.set(n.id, n);
      return Promise.resolve({
        dentryId: n.id,
        version: String(n.version),
        url: `https://drive.example.invalid/${n.id}`,
      });
    },
  };
  /** Folder names from the root, for assertions. */
  const pathOf = (id: string): string[] => {
    const n = nodes.get(id);
    return n?.parent == null ? [] : [...pathOf(n.parent), n.name];
  };
  return { drive, nodes, pathOf };
}
