// knowledge permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const knowledgePermissions = {
  saveArticle: permission('knowledge.article.save', {
    description:
      'Write or change a wiki article; every save is a version. An AI agent proposes it with work.proposal.create (D-96).',
    roles: ['director', 'pm', 'rnd'],
  }),
  archiveArticle: permission('knowledge.article.archive', {
    description: 'Take an article out of the wiki, with the reason; its history stays (D-96).',
    roles: ['director', 'pm', 'rnd'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};
