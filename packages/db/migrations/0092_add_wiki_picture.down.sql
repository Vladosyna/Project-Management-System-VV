-- Reverts 0092_add_wiki_picture. The files stay in object storage; which article text names which file is lost.
DROP TABLE wiki_picture;
