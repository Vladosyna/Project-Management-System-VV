// D-76: R&D engineers keep the photos and files of a device's log, and only those. The project's other files (PO, invoices,
// quotations, DPIA) stay with the roles that already had them (D-46).
import type { Role } from '@ocs/contracts';

/** An engineer without a delivery, sales, finance or management role. */
export const technicalFilesOnly = (roles: readonly Role[]): boolean =>
  roles.includes('rnd') &&
  !roles.some((r) => ['director', 'pm', 'finance', 'sales', 'management', 'sponsor'].includes(r));
