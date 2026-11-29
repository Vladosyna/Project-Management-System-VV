// DingTalk work notices adapter (E9): staff-only notices with a deep link to OCS, plus a fake.
export {
  checkNotice,
  createDingtalkNotices,
  fakeDingtalkNotices,
  MAX_RECIPIENTS,
  NoticeError,
} from './client.ts';
export type { DingtalkNotices, WorkNotice } from './client.ts';
