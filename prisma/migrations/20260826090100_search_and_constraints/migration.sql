-- At most one PUBLISHED version per document. The application already
-- enforces this by archiving the previous published version inside the same
-- transaction that publishes a new one (see lib/document-state-machine.ts),
-- but a DB-level backstop means a bug there can never leave two versions
-- both marked PUBLISHED.
CREATE UNIQUE INDEX "DocumentVersion_documentId_published_unique"
  ON "DocumentVersion" ("documentId")
  WHERE "status" = 'PUBLISHED';

-- Native Postgres full-text search over Document.searchText (title + summary
-- + document number, refreshed on publish - see lib/document-state-machine.ts
-- and app/api/documents/route.ts). No Elasticsearch needed at this scale.
CREATE INDEX "Document_searchText_fts_idx"
  ON "Document"
  USING GIN (to_tsvector('russian', "searchText"));
