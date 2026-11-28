// EU object storage on an S3-compatible service (D-46 (1), CLAUDE.md §3 rule 7: client data stays in the EU). The
// bucket's region must be an EU region; anything else is refused at start. Credentials come from the environment /
// secret store only (rule 6); nothing here logs them or file contents. Objects are written once (If-None-Match) and
// encrypted at rest by the service (SSE).
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { ObjectStore } from './object-store.ts';

export interface S3StoreConfig {
  readonly bucket: string;
  /** e.g. eu-central-1, eu-west-3; must start with "eu-". */
  readonly region: string;
  /** Only for an S3-compatible service other than AWS (its EU endpoint). */
  readonly endpoint?: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
}

/** The part of S3Client the store uses, so tests need no network. */
export interface S3Like {
  send(command: PutObjectCommand | DeleteObjectCommand): Promise<unknown>;
}

const KEY = /^[a-z0-9][a-z0-9/-]{0,199}$/;

export function assertEuRegion(region: string): void {
  if (!/^eu-[a-z]+-\d+$/.test(region))
    throw new Error(`object storage must be in an EU region (got "${region}"), CLAUDE.md §3 rule 7`);
}

export function s3ObjectStore(config: S3StoreConfig, client?: S3Like): ObjectStore {
  assertEuRegion(config.region);
  const s3: S3Like =
    client ??
    new S3Client({
      region: config.region,
      ...(config.endpoint ? { endpoint: config.endpoint, forcePathStyle: true } : {}),
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    });
  const checked = (key: string) => {
    if (!KEY.test(key) || key.includes('..')) throw new Error('invalid object key');
    return key;
  };
  return {
    async put(key, data) {
      await s3.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: checked(key),
          Body: data,
          IfNoneMatch: '*',
          ServerSideEncryption: 'AES256',
        }),
      );
    },
    async discard(key) {
      await s3.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: checked(key) }));
    },
  };
}
