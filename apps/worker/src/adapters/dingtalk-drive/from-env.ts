// The Drive client from the environment (secret store), the same for the worker and the API; undefined: not set up.
import { createDingtalkDrive } from './client.ts';
import type { DingtalkDrive } from './port.ts';

export function dingtalkDriveFromEnv(env: (name: string) => string): DingtalkDrive | undefined {
  const [appKey, appSecret, spaceId, operatorUnionId] = [
    env('OCS_DT_APP_KEY'),
    env('OCS_DT_APP_SECRET'),
    env('OCS_DT_SPACE_ID'),
    env('OCS_DT_OPERATOR_UNION_ID'),
  ];
  if (!appKey || !appSecret || !spaceId || !operatorUnionId) return undefined;
  const archiveFolderName = env('OCS_DT_ARCHIVE_NAME') || '3-海外连锁项目资料归档';
  return createDingtalkDrive({ appKey, appSecret, spaceId, archiveFolderName, operatorUnionId });
}
