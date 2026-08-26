import type { Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Prisma `where` fragment enforcing document visibility for a given caller:
 * HR/Admin see everything; everyone else sees non-restricted documents plus
 * any restricted document they (or their LDAP department) have an explicit
 * DocumentAccess grant for. Spread this into every Document list/lookup
 * query outside the HR/Admin authoring surfaces - it's the same rule
 * lib/access-control.ts applies for a single document, expressed at the
 * query level so restricted rows never even get fetched for VIEWER callers
 * who lack a grant.
 */
export function visibilityWhere(
  userId: string,
  role: Role,
  department: string | null
): Prisma.DocumentWhereInput {
  if (role === "HR" || role === "ADMIN") return {};
  return {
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

const CURRENT_VERSION_INCLUDE = {
  versions: {
    orderBy: { versionNumber: "desc" as const },
    take: 1,
  },
};

export async function currentSessionContext(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { department: true },
  });
  return { department: user.department };
}

/** Picks the PUBLISHED version if one exists, else falls back to the newest version (for HR/Admin previewing drafts). */
export function pickDisplayVersion<T extends { status: string; versionNumber: number }>(
  versions: T[]
): T | undefined {
  return versions.find((v) => v.status === "PUBLISHED") ?? versions[0];
}

export { CURRENT_VERSION_INCLUDE };
