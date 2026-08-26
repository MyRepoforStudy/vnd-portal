import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Baseline: VIEWER+ can see every non-restricted document. For the minority
 * flagged isRestricted, a DocumentAccess grant (by user or by LDAP
 * department) is required - a flat allow-list, not a general permissions
 * engine, since that's all the requirements call for.
 */
export async function canAccessDocument(
  userId: string,
  role: Role,
  document: { id: string; isRestricted: boolean }
): Promise<boolean> {
  if (role === "HR" || role === "ADMIN") return true;
  if (role !== "VIEWER") return false;
  if (!document.isRestricted) return true;

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { department: true } });

  const grant = await prisma.documentAccess.findFirst({
    where: {
      documentId: document.id,
      OR: [
        { granteeType: "USER", userId },
        ...(user?.department ? [{ granteeType: "DEPARTMENT" as const, department: user.department }] : []),
      ],
    },
  });
  return !!grant;
}
