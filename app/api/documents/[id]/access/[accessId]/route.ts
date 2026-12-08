import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireHrOrAdmin, handleApiError, ApiError } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

export async function DELETE(_request: NextRequest, { params }: { params: { id: string; accessId: string } }) {
  try {
    const session = await requireHrOrAdmin();

    const grant = await prisma.documentAccess.findFirst({
      where: { id: params.accessId, documentId: params.id },
      include: { user: { select: { ldapUid: true, fullName: true } } },
    });
    if (!grant) throw new ApiError(404, "Разрешение не найдено");

    await prisma.$transaction(async (tx) => {
      await tx.documentAccess.delete({ where: { id: grant.id } });
      await logAudit(
        tx,
        session.user.id,
        "REVOKE_DOCUMENT_ACCESS",
        { type: "Document", id: params.id },
        grant.granteeType === "DEPARTMENT"
          ? { granteeType: "DEPARTMENT", department: grant.department }
          : { granteeType: "USER", ldapUid: grant.user?.ldapUid, fullName: grant.user?.fullName }
      );
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
