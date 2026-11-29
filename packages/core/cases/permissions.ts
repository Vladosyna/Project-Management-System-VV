// cases permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

const STAFF = ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin'] as const;

export const casesPermissions = {
  openCase: permission('cases.case.open', {
    description:
      'Open a case CS-nnnn for a client problem (E6 AC1): client, store, devices by SN, type, priority, accountable owner (staff), internal and client-facing title, triage facts, source. Starts as New and internal.',
    roles: ['director', 'pm', 'rnd'],
  }),
  caseDetail: permission('cases.caseDetail.read', {
    description:
      'The internal view of a case (staff): all fields, devices, work items and the case ETA = latest ETA of its open blocking work items (E6 AC1–AC2).',
    roles: [...STAFF],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};
