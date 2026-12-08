import { prisma } from "@/lib/prisma";
import type { Role } from "@prisma/client";

/**
 * Builds a prefix-matching tsquery from free text: "регламент плат" ->
 * "регламент:* & плат:*", so results appear while a word is still being
 * typed. Only letters and digits survive, which also keeps the string from
 * ever being malformed tsquery syntax (it is passed as a bound parameter).
 */
function toPrefixTsQuery(query: string): string {
  const tokens = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return tokens
    .filter((t) => t.length >= 2)
    .map((t) => `${t}:*`)
    .join(" & ");
}

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Ids of documents matching a search, best match first. Matches on:
 * - full text (Postgres tsvector/GIN over title, number, description,
 *   keywords and department - see buildSearchText in lib/documents.ts),
 * - a substring of the title, number or responsible department (document
 *   numbers like "ВНД-014" don't tokenize the way people type them),
 * - the name of the document's category or its parent category.
 *
 * Applies the same visibility rule as visibilityWhere() in lib/documents.ts
 * (raw SQL can't reuse that Prisma fragment): HR/Admin see everything;
 * others only published, undeleted documents that are unrestricted or
 * explicitly granted to them or their department. Deleted documents are
 * excluded for everyone.
 */
export async function searchDocumentIds(
  query: string,
  opts: { userId: string; role: Role; department: string | null }
): Promise<string[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const tsQuery = toPrefixTsQuery(trimmed);
  const like = `%${escapeLike(trimmed)}%`;
  const seesAll = opts.role === "HR" || opts.role === "ADMIN";

  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT d.id
    FROM "Document" d
    JOIN "Category" c ON c.id = d."categoryId"
    LEFT JOIN "Category" pc ON pc.id = c."parentId"
    WHERE d."archivedAt" IS NULL
      AND (
        (${tsQuery} <> '' AND to_tsvector('russian', d."searchText") @@ to_tsquery('russian', ${tsQuery}))
        OR d."title" ILIKE ${like}
        OR d."documentNumber" ILIKE ${like}
        OR d."ownerDepartment" ILIKE ${like}
        OR c."name" ILIKE ${like}
        OR pc."name" ILIKE ${like}
      )
      AND (
        ${seesAll}
        OR EXISTS (
          SELECT 1 FROM "DocumentVersion" dv
          WHERE dv."documentId" = d.id AND dv."status" = 'PUBLISHED'
        )
      )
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
    ORDER BY
      -- Title/number hits first: someone typing a number wants that document.
      (d."title" ILIKE ${like} OR d."documentNumber" ILIKE ${like}) DESC,
      CASE WHEN ${tsQuery} <> ''
        THEN ts_rank(to_tsvector('russian', d."searchText"), to_tsquery('russian', ${tsQuery}))
        ELSE 0 END DESC,
      d."publishedAt" DESC NULLS LAST
    LIMIT 200
  `;
  return rows.map((r) => r.id);
}
