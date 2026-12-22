// D-46 (1), D-48: the S3 store takes the deployment's region, writes once with encryption at rest, and checks keys. A recording client stands in for S3; no network, no credentials.
import { describe, expect, it } from 'vitest';
import { GetObjectCommand, PutObjectCommand, type DeleteObjectCommand } from '@aws-sdk/client-s3';
import { s3ObjectStore, type S3Like } from '../s3-object-store.ts';

const config = { bucket: 'ocs-files', region: 'eu-central-1', accessKeyId: 'test', secretAccessKey: 'test' };
function recording() {
  const sent: (PutObjectCommand | GetObjectCommand | DeleteObjectCommand)[] = [];
  const client: S3Like = {
    send: (c) => {
      sent.push(c);
      const Body = { transformToByteArray: () => Promise.resolve(new Uint8Array([7])) };
      return Promise.resolve(c instanceof GetObjectCommand ? { Body } : {});
    },
  };
  return { client, sent };
}

describe('S3 object store', () => {
  it('accepts any region the deployment chose (D-48)', () => {
    expect(() => s3ObjectStore({ ...config, region: 'ap-southeast-3' }, recording().client)).not.toThrow();
  });

  it('writes once, encrypted at rest, under the key OCS made', async () => {
    const { client, sent } = recording();
    await s3ObjectStore(config, client).put('sites/abc/123', new Uint8Array([1, 2]));
    const put = sent[0];
    expect(put).toBeInstanceOf(PutObjectCommand);
    expect(put?.input).toMatchObject({
      Bucket: 'ocs-files',
      Key: 'sites/abc/123',
      IfNoneMatch: '*',
      ServerSideEncryption: 'AES256',
    });
  });

  it('reads an object back', async () => {
    expect(await s3ObjectStore(config, recording().client).get('sites/abc/123')).toEqual(new Uint8Array([7]));
  });

  it('refuses a key with path tricks', async () => {
    const store = s3ObjectStore(config, recording().client);
    await expect(store.put('../etc/passwd', new Uint8Array([1]))).rejects.toThrow('invalid object key');
    await expect(store.discard('sites/../x')).rejects.toThrow('invalid object key');
  });
});
