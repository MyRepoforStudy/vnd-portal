import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireHrOrAdmin, handleApiError, ApiError } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

/** Undoes a soft delete (DELETE /api/documents/[id]). */
export async function POST(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireHrOrAdmin();
    const existing = await prisma.document.findUnique({ where: { id: params.id }, select: { archivedAt: true } });
    if (!existing) throw new ApiError(404, "Документ не найден");
    if (!existing.archivedAt) throw new ApiError(400, "Документ не удалён");

    await prisma.$transaction(async (tx) => {
      await tx.document.update({ where: { id: params.id }, data: { archivedAt: null } });
      await logAudit(tx, session.user.id, "RESTORE_DOCUMENT", { type: "Document", id: params.id });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
