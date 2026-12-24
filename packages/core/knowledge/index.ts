// knowledge — Articles of the internal wiki with their history (D-55, D-96)
// Public API: other modules and apps may import only what this file exports (02-architecture §2).
export { knowledgePermissions } from './permissions.ts';
export { saveArticle } from './commands/save-article.ts';
export { archiveArticle } from './commands/archive-article.ts';
export { addPicture, wikiPicturePolicy } from './commands/add-picture.ts';
export { article } from './queries/article.ts';
export { articles } from './queries/articles.ts';
export { picture as wikiPicture } from './queries/picture.ts';
