// D-46 (1), CLAUDE.md §3 rule 7: the S3 store refuses a non-EU region, writes once with encryption at rest, and checks
// keys. A recording client stands in for S3; no network, no credentials.
import { describe, expect, it } from 'vitest';
import { PutObjectCommand, type DeleteObjectCommand } from '@aws-sdk/client-s3';
import { assertEuRegion, s3ObjectStore, type S3Like } from '../s3-object-store.ts';

const config = { bucket: 'ocs-files', region: 'eu-central-1', accessKeyId: 'test', secretAccessKey: 'test' };
function recording() {
  const sent: (PutObjectCommand | DeleteObjectCommand)[] = [];
  const client: S3Like = {
    send: (c) => {
      sent.push(c);
      return Promise.resolve({});
    },
  };
  return { client, sent };
}

describe('S3 object store (EU)', () => {
  it('refuses a region outside the EU', () => {
    expect(() => {
      assertEuRegion('us-east-1');
    }).toThrow(/EU region/);
    expect(() => s3ObjectStore({ ...config, region: 'cn-north-1' }, recording().client)).toThrow(/EU region/);
    expect(() => {
      assertEuRegion('eu-west-3');
    }).not.toThrow();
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

  it('refuses a key with path tricks', async () => {
    const store = s3ObjectStore(config, recording().client);
    await expect(store.put('../etc/passwd', new Uint8Array([1]))).rejects.toThrow('invalid object key');
    await expect(store.discard('sites/../x')).rejects.toThrow('invalid object key');
  });
});
