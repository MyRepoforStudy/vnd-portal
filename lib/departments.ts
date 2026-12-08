import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Department names to suggest in forms and filters: those seen in LDAP
 * (User.department) plus those already used on documents and access grants.
 * Free text is still accepted wherever these are offered.
 */
export async function getDepartmentSuggestions(): Promise<string[]> {
  const [users, documents, grants] = await Promise.all([
    prisma.user.findMany({ where: { department: { not: null } }, distinct: ["department"], select: { department: true } }),
    prisma.document.findMany({
      where: { ownerDepartment: { not: null } },
      distinct: ["ownerDepartment"],
      select: { ownerDepartment: true },
    }),
    prisma.documentAccess.findMany({
      where: { department: { not: null } },
      distinct: ["department"],
      select: { department: true },
    }),
  ]);
  const names = [
    ...users.map((u) => u.department),
    ...documents.map((d) => d.ownerDepartment),
    ...grants.map((g) => g.department),
  ].filter((name): name is string => !!name);
  return Array.from(new Set(names)).sort((a, b) => a.localeCompare(b, "ru"));
}

/** Departments that actually own at least one of the given documents - for list filters. */
export async function getOwnerDepartments(where: Prisma.DocumentWhereInput): Promise<string[]> {
  const rows = await prisma.document.findMany({
    where: { AND: [where, { ownerDepartment: { not: null } }] },
    distinct: ["ownerDepartment"],
    select: { ownerDepartment: true },
  });
  return rows
    .map((r) => r.ownerDepartment)
    .filter((name): name is string => !!name)
    .sort((a, b) => a.localeCompare(b, "ru"));
}
