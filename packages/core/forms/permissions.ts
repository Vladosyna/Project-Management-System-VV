// forms permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const formsPermissions = {
  createTemplate: permission('forms.template.create', {
    description:
      "Create a Market Input form template (D-37, MI-1): name, version, scope (base, or a client's, optionally a programme or country, as gate templates D-32) and its fields (section, labels EN/中文, type, required/optional/conditional, who answers, options, guidance, due offset). A new version never rewrites answers already given.",
    roles: ['director', 'sponsor'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};
