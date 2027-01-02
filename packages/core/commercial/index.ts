// commercial — Commercial status per site: client PO, DPIA, client invoice, price-list price (D-34 N2, E13)
// Public API: other modules and apps may import only what this file exports (02-architecture §2).
export { commercialPermissions } from './permissions.ts';
export { proposeRecord } from './commands/propose-record.ts';
export { confirmRecord } from './commands/confirm-record.ts';
export { siteCommercial } from './queries/site-commercial.ts';
/** Exact money conversion, shared with installer quotes (E12). */
export { isAmount, isRate, toCents, toEur } from './rules/money.ts';
export { archiveRecord } from './commands/archive-record.ts';
export { gaps } from './queries/gaps.ts';
export { portfolio } from './queries/portfolio.ts';
export { proposeCountry } from './commands/propose-country.ts';
export { confirmCountry } from './commands/confirm-country.ts';
export { rejectCountry } from './commands/reject-country.ts';
export { weeklyChanges } from './queries/weekly-changes.ts';
export { linkSites, recordCovers } from './commands/link-sites.ts';
export { unlinkSite } from './commands/unlink-site.ts';
export { commercialCoverage, type StoreCoverage } from './coverage.ts';
export { countryCompliance } from './queries/country-compliance.ts';
export {
  directorIds,
  pendingCommercial,
  pendingCountryCompliance,
  pendingPoExceptions,
  searchCommercial,
} from './repository.ts';
/** D-66 (2): a store's share of an installer document; here because R27 needs it and installers builds on commercial. */
export { documentShares, fmtCents, signedCents, toEurCents } from './rules/document-share.ts';
/** I3 (D-58): a letter of commitment instead of the client PO, until a date. */
export { approvePoException, requestPoException, withdrawPoException } from './commands/po-exception.ts';
export { poExceptionQuery } from './queries/po-exception.ts';
/** D-107: the warranty of a client's stores. */
export { setWarranty } from './commands/set-warranty.ts';
export { warranty } from './queries/warranty.ts';
