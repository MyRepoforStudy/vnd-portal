import type { Prisma, Role } from "@prisma/client";
import { DAY_MS } from "@/lib/format";
import { FILE_TYPES, isFileTypeKey } from "@/lib/file-types";

export function isHrPlus(role: Role): boolean {
  return role === "HR" || role === "ADMIN";
}

/**
 * Prisma `where` fragment enforcing document visibility for a given caller:
 * HR/Admin see everything, drafts and deleted documents included (lists
 * still filter deleted ones out explicitly). Everyone else sees only
 * documents that aren't deleted and have a PUBLISHED version - so a
 * document HR is still preparing doesn't leak its title/number into lists,
 * search or the detail page - and, of those, non-restricted ones plus
 * restricted ones they (or their LDAP department) have an explicit
 * DocumentAccess grant for. Combine it with other conditions via `AND: [...]`
 * (it has its own `versions`/`OR` keys that a spread could overwrite);
 * lib/access-control.ts applies the same rule to a single document, and
 * lib/search.ts mirrors it in raw SQL.
 */
export function visibilityWhere(
  userId: string,
  role: Role,
  department: string | null
): Prisma.DocumentWhereInput {
  if (isHrPlus(role)) return {};
  return {
    archivedAt: null,
    versions: { some: { status: "PUBLISHED" } },
    OR: [
      { isRestricted: false },
      {
        isRestricted: true,
        access: {
          some: {
            OR: [
              { granteeType: "USER", userId },
              ...(department ? [{ granteeType: "DEPARTMENT" as const, department }] : []),
            ],
          },
        },
      },
    ],
  };
}

/**
 * Which version to include alongside a Document in list views: the newest
 * one (draft or not) for HR/Admin, but only the PUBLISHED one for everyone
 * else - otherwise a VIEWER would see the status/dates of a new draft
 * edition HR is preparing on top of a published document.
 */
export function listVersionsArg(role: Role) {
  return isHrPlus(role)
    ? { orderBy: { versionNumber: "desc" as const }, take: 1 }
    : { where: { status: "PUBLISHED" as const }, take: 1 };
}

/** What every document list (home blocks, category page, search, favorites) includes per row. */
export function listInclude(role: Role) {
  return {
    category: { include: { parent: true } },
    versions: listVersionsArg(role),
  } satisfies Prisma.DocumentInclude;
}

/**
 * Text the full-text index runs over. Category names aren't baked in -
 * search joins them at query time (lib/search.ts) so renaming a category
 * doesn't require re-indexing its documents.
 */
export function buildSearchText(doc: {
  title: string;
  documentNumber?: string | null;
  description?: string | null;
  keywords?: string | null;
  ownerDepartment?: string | null;
}): string {
  return [doc.title, doc.documentNumber, doc.description, doc.keywords, doc.ownerDepartment]
    .filter(Boolean)
    .join(" ");
}

/** Link to a document's file; HR/Admin pass the version they're looking at (it may be a draft). */
export function downloadUrl(documentId: string, opts: { versionId?: string; inline?: boolean } = {}): string {
  const qs = new URLSearchParams();
  if (opts.versionId) qs.set("versionId", opts.versionId);
  if (opts.inline) qs.set("inline", "1");
  const query = qs.toString();
  return `/api/documents/${documentId}/download${query ? `?${query}` : ""}`;
}

// ---- List sorting / filtering (category page, all documents, search) ----

export type ListSort = "date" | "title" | "department" | "relevance";
export type ListView = "table" | "cards";

export interface ListParams {
  sort?: string;
  type?: string;
  dept?: string;
  /** HR/Admin only: "published" | "work" (draft or on review) */
  status?: string;
  view?: string;
}

/** Cookie remembering the table/cards choice across pages; set client-side by ListControls. */
export const VIEW_COOKIE = "docs_view";

/** ?view= wins; otherwise the remembered choice; otherwise a table. */
export function parseView(param: string | undefined, cookieValue?: string): ListView {
  return (param ?? cookieValue) === "cards" ? "cards" : "table";
}

export function listOrderBy(sort: string | undefined): Prisma.DocumentOrderByWithRelationInput[] {
  switch (sort) {
    case "title":
      return [{ title: "asc" }];
    case "department":
      return [{ ownerDepartment: { sort: "asc", nulls: "last" } }, { title: "asc" }];
    default:
      return [{ publishedAt: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }];
  }
}

/** Filters chosen in the list controls, as a `where` fragment (combine with AND). */
export function listFilterWhere(params: ListParams, role: Role): Prisma.DocumentWhereInput {
  const hr = isHrPlus(role);
  const conditions: Prisma.DocumentWhereInput[] = [];
  if (isFileTypeKey(params.type)) {
    const mimes = [...FILE_TYPES[params.type].mimes];
    // Readers only ever get the published edition, so that's the file that counts.
    conditions.push({ versions: { some: hr ? { mimeType: { in: mimes } } : { mimeType: { in: mimes }, status: "PUBLISHED" } } });
  }
  if (params.dept) conditions.push({ ownerDepartment: params.dept });
  if (hr && params.status === "published") conditions.push({ versions: { some: { status: "PUBLISHED" } } });
  if (hr && params.status === "work") {
    conditions.push({ versions: { some: { status: { in: ["DRAFT", "ON_REVIEW"] } } } });
  }
  return { AND: conditions };
}

/** Picks the PUBLISHED version if one exists, else the newest version (for HR/Admin working on drafts). */
export function pickDisplayVersion<T extends { status: string; versionNumber: number }>(
  versions: T[]
): T | undefined {
  return (
    versions.find((v) => v.status === "PUBLISHED") ??
    [...versions].sort((a, b) => b.versionNumber - a.versionNumber)[0]
  );
}

/** Documents whose review deadline is within this many days count as "due soon". */
export const REVIEW_SOON_DAYS = 30;

export type ReviewState = "overdue" | "soon" | "ok";

/**
 * reviewDueAt is a calendar date (UTC midnight): the document is overdue
 * once that whole day has passed, and "due soon" within REVIEW_SOON_DAYS.
 */
export function reviewState(reviewDueAt: Date | null, now: Date = new Date()): ReviewState | null {
  if (!reviewDueAt) return null;
  if (reviewDueAt.getTime() + DAY_MS <= now.getTime()) return "overdue";
  if (reviewDueAt.getTime() - now.getTime() <= REVIEW_SOON_DAYS * DAY_MS) return "soon";
  return "ok";
}

/** `where` fragment for documents that are overdue or due for review within REVIEW_SOON_DAYS. */
export function reviewDueWhere(now: Date = new Date()): Prisma.DocumentWhereInput {
  return { reviewDueAt: { lte: new Date(now.getTime() + REVIEW_SOON_DAYS * DAY_MS) } };
}
