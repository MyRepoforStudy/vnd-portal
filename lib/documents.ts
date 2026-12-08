import type { Prisma, Role } from "@prisma/client";
import { DAY_MS } from "@/lib/format";

export function isHrPlus(role: Role): boolean {
  return role === "HR" || role === "ADMIN";
}

/**
 * Prisma `where` fragment enforcing document visibility for a given caller:
 * HR/Admin see everything, drafts included. Everyone else sees only
 * documents that have a PUBLISHED version - so a document HR is still
 * preparing doesn't leak its title/number into lists, search or the
 * detail page - and, of those, non-restricted ones plus restricted ones
 * they (or their LDAP department) have an explicit DocumentAccess grant for.
 * Spread this into every Document list/lookup query outside the HR/Admin
 * authoring surfaces; lib/access-control.ts applies the same access rule
 * to a single document, and lib/search.ts mirrors it in raw SQL.
 */
export function visibilityWhere(
  userId: string,
  role: Role,
  department: string | null
): Prisma.DocumentWhereInput {
  if (isHrPlus(role)) return {};
  return {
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
