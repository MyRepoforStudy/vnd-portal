import { prisma } from "@/lib/prisma";
import type { Role } from "@prisma/client";

export interface DocumentSearchHit {
  id: string;
  title: string;
  documentNumber: string | null;
  categoryId: string;
  isRestricted: boolean;
}

/**
 * Full-text search over Document.searchText via Postgres's native
 * tsvector/GIN index (see prisma/migrations/*_search_index) - no
 * Elasticsearch needed at this scale. RBAC/ACL filtering happens in the
 * caller (VIEWER/HR/ADMIN callers get different visibility), this only
 * ranks matches.
 */
export async function searchDocuments(
  query: string,
  opts: { userId: string; role: Role; department: string | null }
): Promise<DocumentSearchHit[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const seesAll = opts.role === "HR" || opts.role === "ADMIN";

  const rows = await prisma.$queryRaw<DocumentSearchHit[]>`
    SELECT d.id, d.title, d."documentNumber", d."categoryId", d."isRestricted"
    FROM "Document" d
    WHERE d."archivedAt" IS NULL
      AND to_tsvector('russian', d."searchText") @@ plainto_tsquery('russian', ${trimmed})
      AND (
        ${seesAll}
        OR d."isRestricted" = false
        OR EXISTS (
          SELECT 1 FROM "DocumentAccess" da
          WHERE da."documentId" = d.id
            AND (
              (da."granteeType" = 'USER' AND da."userId" = ${opts.userId})
              OR (da."granteeType" = 'DEPARTMENT' AND da."department" = ${opts.department})
            )
        )
      )
    ORDER BY ts_rank(to_tsvector('russian', d."searchText"), plainto_tsquery('russian', ${trimmed})) DESC
    LIMIT 30
  `;
  return rows;
}
