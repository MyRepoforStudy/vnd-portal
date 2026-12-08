-- Document library (БВД) structure: responsible department, description,
-- keywords and publication date on documents, icons on categories,
-- per-user view tracking (recently opened / popular), soft delete audit.

-- AlterEnum (PostgreSQL 12+ allows several ADD VALUE in one migration)
ALTER TYPE "AuditAction" ADD VALUE 'DELETE_DOCUMENT';
ALTER TYPE "AuditAction" ADD VALUE 'RESTORE_DOCUMENT';
ALTER TYPE "AuditAction" ADD VALUE 'DELETE_CATEGORY';

-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "icon" TEXT;

-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "description" TEXT,
ADD COLUMN     "keywords" TEXT,
ADD COLUMN     "ownerDepartment" TEXT,
ADD COLUMN     "publishedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "DocumentView" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "viewCount" INTEGER NOT NULL DEFAULT 1,
    "lastViewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DocumentView_userId_lastViewedAt_idx" ON "DocumentView"("userId", "lastViewedAt");

-- CreateIndex
CREATE INDEX "DocumentView_documentId_idx" ON "DocumentView"("documentId");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentView_userId_documentId_key" ON "DocumentView"("userId", "documentId");

-- CreateIndex
CREATE INDEX "Document_ownerDepartment_idx" ON "Document"("ownerDepartment");

-- CreateIndex
CREATE INDEX "Document_publishedAt_idx" ON "Document"("publishedAt");

-- AddForeignKey
ALTER TABLE "DocumentView" ADD CONSTRAINT "DocumentView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentView" ADD CONSTRAINT "DocumentView_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: until now the "short description" entered when creating a
-- document was stored as the first version's summary; later versions'
-- summaries describe what changed, so only v1 is the document description.
UPDATE "Document" d
SET "description" = v."summary"
FROM "DocumentVersion" v
WHERE v."documentId" = d."id" AND v."versionNumber" = 1 AND d."description" IS NULL;

-- Backfill: publication date of the current edition.
UPDATE "Document" d
SET "publishedAt" = v."publishedAt"
FROM "DocumentVersion" v
WHERE v."documentId" = d."id" AND v."status" = 'PUBLISHED';

-- Starter category structure from the БВД requirements - only on an empty
-- install, so categories HR already created are never duplicated.
INSERT INTO "Category" ("id", "name", "slug", "icon", "order")
SELECT gen_random_uuid()::text, c.name, c.slug, c.icon, c.ord
FROM (VALUES
  ('Нормативные документы',          'normative',      'scale',    0),
  ('Бизнес-процессы и регламенты',   'processes',      'workflow', 1),
  ('Инструкции',                     'instructions',   'book',     2),
  ('Кадровые документы',             'hr',             'users',    3),
  ('Информационная безопасность',    'infosec',        'shield',   4),
  ('Финансовые документы',           'finance',        'wallet',   5),
  ('Административные документы',     'administrative', 'building', 6),
  ('Формы и шаблоны',                'templates',      'template', 7),
  ('Прочие документы',               'other',          'folder',   8)
) AS c(name, slug, icon, ord)
WHERE NOT EXISTS (SELECT 1 FROM "Category");
