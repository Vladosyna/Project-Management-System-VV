-- Reverts 0091_add_wiki_article. The articles and their history are lost: export them first.
DROP TABLE wiki_article_version;
DROP TABLE wiki_article;
