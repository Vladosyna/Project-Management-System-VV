// Object storage on an S3-compatible service (D-46 (1)). The region is a deployment setting decided with Legal per
// client (D-48): EU for European clients, another region elsewhere; the code does not restrict it. Credentials come from the environment /
// secret store only (rule 6); nothing here logs them or file contents. Objects are written once (If-None-Match) and
// encrypted at rest by the service (SSE).
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { ObjectStore } from '../../worker/src/index.ts';

export interface S3StoreConfig {
  readonly bucket: string;
  /** e.g. eu-central-1, ap-southeast-3 — chosen per deployment (D-48). */
  readonly region: string;
  /** Only for an S3-compatible service other than AWS (its EU endpoint). */
  readonly endpoint?: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
}

/** The part of S3Client the store uses, so tests need no network. */
export interface S3Like {
  send(command: PutObjectCommand | GetObjectCommand | DeleteObjectCommand): Promise<unknown>;
}

const KEY = /^[a-z0-9][a-z0-9/-]{0,199}$/;

export function s3ObjectStore(config: S3StoreConfig, client?: S3Like): ObjectStore {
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
    async get(key) {
      const out = (await s3.send(new GetObjectCommand({ Bucket: config.bucket, Key: checked(key) }))) as {
        Body?: { transformToByteArray(): Promise<Uint8Array> };
      };
      if (!out.Body) throw new Error('empty object');
      return new Uint8Array(await out.Body.transformToByteArray());
    },
    async discard(key) {
      await s3.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: checked(key) }));
    },
  };
}
