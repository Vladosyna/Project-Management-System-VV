// knowledge permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { staffRoles } from '@ocs/contracts';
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
  articles: permission('knowledge.articles.read', {
    description:
      'Find wiki articles by words of the title or the text, and the ones still to be written (D-96).',
    roles: [...staffRoles, 'ai_agent'],
  }),
  article: permission('knowledge.article.read', {
    description: 'Read a wiki article, where its links lead, what links to it, and its versions (D-96).',
    roles: [...staffRoles, 'ai_agent'],
  }),
  addPicture: permission('knowledge.picture.add', {
    description: 'Add a picture (JPEG, PNG) to show in wiki articles; a person only (D-96).',
    roles: ['director', 'pm', 'rnd'],
  }),
  picture: permission('knowledge.picture.read', {
    description: 'See a picture of a wiki article (D-96).',
    roles: [...staffRoles],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};
