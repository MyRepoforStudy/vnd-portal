-- New audit actions: direct access grants/revocations on restricted
-- documents, and audit-log exports (who downloaded the audit trail is itself
-- an auditable event).
ALTER TYPE "AuditAction" ADD VALUE 'GRANT_DOCUMENT_ACCESS';
ALTER TYPE "AuditAction" ADD VALUE 'REVOKE_DOCUMENT_ACCESS';
ALTER TYPE "AuditAction" ADD VALUE 'EXPORT_AUDIT_LOG';

-- Review deadline (document-level) and effective date (per edition).
ALTER TABLE "Document" ADD COLUMN "reviewDueAt" TIMESTAMP(3);
ALTER TABLE "DocumentVersion" ADD COLUMN "effectiveFrom" TIMESTAMP(3);
CREATE INDEX "Document_reviewDueAt_idx" ON "Document"("reviewDueAt");

-- Drop exact duplicate grants (possible before this migration if the same
-- document-access request was approved twice) so the unique indexes below
-- can be created on an existing database.
DELETE FROM "DocumentAccess" a
USING "DocumentAccess" b
WHERE a."id" > b."id"
  AND a."documentId" = b."documentId"
  AND a."granteeType" = b."granteeType"
  AND a."userId" IS NOT DISTINCT FROM b."userId"
  AND a."department" IS NOT DISTINCT FROM b."department";

CREATE UNIQUE INDEX "DocumentAccess_documentId_userId_key" ON "DocumentAccess"("documentId", "userId");
CREATE UNIQUE INDEX "DocumentAccess_documentId_department_key" ON "DocumentAccess"("documentId", "department");
