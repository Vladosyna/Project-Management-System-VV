// Real DingTalk Drive client (D-46) over the enterprise-storage OpenAPI v1.0 (spaceId + dentry id family):
// list dentries, add folder, upload info (HEADER_SIGNATURE) → PUT to the signed URL → commit; reading back (D-97):
// dentry query, download info → GET from the signed URL. Every call names the
// operator: the dedicated service account's unionId (`OCS Bot`, 28 Nov); who confirmed the file is in the OCS audit.
// There is deliberately no delete, move, permission or recycle-bin call here (CLAUDE.md rule 10; a test checks it).
// The app token comes from dingtalk-auth; nothing here logs tokens, signed URLs or file contents.
import { z } from 'zod';
import { appToken, type DingtalkFetch } from '../dingtalk-auth/token.ts';
import { type DingtalkDrive, type DriveEntry, DriveError, type DriveUpload } from './port.ts';

const API = 'https://api.dingtalk.com/v1.0/storage/spaces';
const PAGE = 50;
/** v1.0 parentId of the space root. */
const SPACE_ROOT = '0';

const Dentry = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string(),
  version: z.union([z.number(), z.string()]).optional(),
  uuid: z.string().optional(),
  size: z.number().optional(),
  status: z.string().optional(),
});
const ListBody = z.object({ dentries: z.array(Dentry).default([]), nextToken: z.string().nullish() });
const OneBody = z.object({ dentry: Dentry });
const UploadInfo = z.object({
  uploadKey: z.string(),
  headerSignatureInfo: z.object({
    resourceUrls: z.array(z.string()).min(1),
    headers: z.record(z.string(), z.string()).default({}),
  }),
});

const DownloadInfo = z.object({
  headerSignatureInfo: z.object({
    resourceUrls: z.array(z.url().startsWith('https://')).min(1),
    headers: z.record(z.string(), z.string()).default({}),
  }),
});

export type GetFetch = (
  url: string,
  init: { method: 'GET'; headers: Record<string, string> },
) => Promise<{ status: number; body: AsyncIterable<Uint8Array> | null }>;

export type PutFetch = (
  url: string,
  init: { method: 'PUT'; headers: Record<string, string>; body: Uint8Array },
) => Promise<{ status: number }>;

export interface DriveConfig {
  readonly appKey: string;
  readonly appSecret: string;
  /** Enterprise storage space of `0交付中心项目文档` (from `dws wiki space list --type orgSpace`). Config, not a secret. */
  readonly spaceId: string;
  /** Name of the archive folder at the space root (SOP-DEL-02 §3, sop-path.config `root[1]`). Resolved by name to
   * its v1.0 numeric dentry id; the string dentryUuid that dws shows (`rootFolderId`) is v2.0 and is never mixed in. */
  readonly archiveFolderName: string;
  /** unionId of the service account that performs the writes. */
  readonly operatorUnionId: string;
}

class DriveHttpError extends DriveError {
  readonly status: number;
  constructor(status: number) {
    super(`DingTalk storage HTTP ${String(status)}`);
    this.status = status;
  }
}

const toEntry = (d: z.infer<typeof Dentry>): DriveEntry => ({
  id: d.id,
  name: d.name,
  type: d.type.toUpperCase() === 'FOLDER' ? 'folder' : 'file',
});

export function createDingtalkDrive(
  config: DriveConfig,
  options: { fetch?: DingtalkFetch; put?: PutFetch; get?: GetFetch; now?: () => number } = {},
): DingtalkDrive {
  const doFetch: DingtalkFetch = options.fetch ?? globalThis.fetch;
  const doPut: PutFetch = options.put ?? globalThis.fetch;
  const doGet: GetFetch = options.get ?? globalThis.fetch;
  const token = appToken(config, { fetch: doFetch, ...(options.now ? { now: options.now } : {}) });
  const space = `${API}/${encodeURIComponent(config.spaceId)}`;
  const who = `unionId=${encodeURIComponent(config.operatorUnionId)}`;

  async function call<T>(
    method: 'GET' | 'POST',
    url: string,
    schema: z.ZodType<T>,
    body?: unknown,
  ): Promise<T> {
    const res = await doFetch(url, {
      method,
      headers: { 'x-acs-dingtalk-access-token': await token.get(), 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (res.status === 401) token.reset();
    if (res.status !== 200) throw new DriveHttpError(res.status);
    return schema.parse(await res.json());
  }

  let archiveId: string | null = null;

  async function list(folderId: string): Promise<DriveEntry[]> {
    const out: DriveEntry[] = [];
    let next: string | null | undefined;
    do {
      const q = new URLSearchParams({
        parentId: folderId,
        maxResults: String(PAGE),
        orderBy: 'NAME',
        order: 'ASC',
      });
      if (next) q.set('nextToken', next);
      const page = await call('GET', `${space}/dentries?${q.toString()}&${who}`, ListBody);
      out.push(...page.dentries.map(toEntry));
      next = page.nextToken; // every page, or later folders silently go missing
    } while (next);
    return out;
  }

  return {
    async root() {
      if (archiveId) return archiveId;
      const hit = (await list(SPACE_ROOT)).find(
        (e) => e.type === 'folder' && e.name === config.archiveFolderName,
      );
      if (!hit) throw new DriveError('archive folder not found at the space root');
      archiveId = hit.id;
      return hit.id;
    },

    list,

    async createFolder(parentId, name) {
      const body = { name, option: { conflictStrategy: 'RETURN_DENTRY_IF_EXISTS' } };
      const r = await call(
        'POST',
        `${space}/dentries/${encodeURIComponent(parentId)}/folders?${who}`,
        OneBody,
        body,
      );
      return toEntry(r.dentry);
    },

    async upload(folderId, name, data): Promise<DriveUpload> {
      const info = await call('POST', `${space}/files/uploadInfos/query?${who}`, UploadInfo, {
        protocol: 'HEADER_SIGNATURE',
        multipart: false,
        option: { preCheckParam: { size: data.byteLength, parentId: folderId, name } },
      });
      const put = await doPut(info.headerSignatureInfo.resourceUrls[0] ?? '', {
        method: 'PUT',
        // Only the headers DingTalk signed (Authorization, x-oss-date); any extra header breaks the signature (403).
        headers: info.headerSignatureInfo.headers,
        body: data,
      });
      if (put.status < 200 || put.status >= 300)
        throw new DriveError(`signed upload HTTP ${String(put.status)}`);
      // OVERWRITE keeps one file per name: a re-upload becomes a new version, never "name (1).pdf" (D-46).
      const r = await call('POST', `${space}/files/commit?${who}`, OneBody, {
        uploadKey: info.uploadKey,
        name,
        parentId: folderId,
        option: { size: data.byteLength, conflictStrategy: 'OVERWRITE' },
      });
      return {
        dentryId: r.dentry.id,
        version: String(r.dentry.version ?? '1'),
        // Opens in DingTalk; DingTalk checks the viewer's own access. Link form to confirm on the first real upload.
        url: `https://alidocs.dingtalk.com/i/nodes/${encodeURIComponent(r.dentry.uuid ?? r.dentry.id)}`,
      };
    },

    async state(dentryId) {
      const url = `${space}/dentries/${encodeURIComponent(dentryId)}/query?${who}`;
      try {
        const { dentry } = await call('POST', url, OneBody, {});
        // In the recycle bin the dentry still answers, with another status: for OCS the file is gone.
        if (dentry.status !== undefined && dentry.status.toUpperCase() !== 'NORMAL') return undefined;
        if (dentry.version === undefined || dentry.size === undefined)
          throw new DriveError('DingTalk gave no version or size for the file');
        return { version: String(dentry.version), size: dentry.size };
      } catch (e) {
        // Only "not found" means gone; no right to read (403) must never look like a deleted file.
        if (e instanceof DriveHttpError && e.status === 404) return undefined;
        throw e;
      }
    },

    async download(dentryId, version, maxBytes) {
      const url = `${space}/dentries/${encodeURIComponent(dentryId)}/downloadInfos/query?${who}`;
      const info = await call('POST', url, DownloadInfo, {
        option: { version: Number(version), preferIntranet: false },
      });
      const res = await doGet(info.headerSignatureInfo.resourceUrls[0] ?? '', {
        method: 'GET',
        headers: info.headerSignatureInfo.headers, // only the signed ones, as for the upload
      });
      if (res.status !== 200 || !res.body) throw new DriveError(`signed download HTTP ${String(res.status)}`);
      const parts: Uint8Array[] = [];
      let size = 0;
      for await (const part of res.body) {
        size += part.byteLength;
        if (size > maxBytes) throw new DriveError('the file in DingTalk is larger than expected');
        parts.push(part);
      }
      return new Uint8Array(Buffer.concat(parts));
    },
  };
}
