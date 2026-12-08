import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, handleApiError, ApiError } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

const schema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  decisionNote: z.string().max(1000).optional(),
});

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireAdmin();
    const { status, decisionNote } = schema.parse(await request.json());

    const accessRequest = await prisma.accessRequest.findUnique({ where: { id: params.id } });
    if (!accessRequest) throw new ApiError(404, "Заявка не найдена");
    if (accessRequest.status !== "PENDING") throw new ApiError(400, "Заявка уже обработана");

    await prisma.$transaction(async (tx) => {
      await tx.accessRequest.update({
        where: { id: params.id },
        data: {
          status,
          decisionNote,
          decidedById: session.user.id,
          decidedAt: new Date(),
        },
      });

      if (status === "APPROVED") {
        if (accessRequest.type === "ROLE_GRANT") {
          await tx.user.update({
            where: { id: accessRequest.requesterId },
            data: { role: accessRequest.requestedRole ?? "VIEWER" },
          });
        } else if (accessRequest.type === "DOCUMENT_ACCESS" && accessRequest.documentId) {
          // upsert, not create: HR may already have granted this person
          // access directly, and (documentId, userId) is unique.
          await tx.documentAccess.upsert({
            where: {
              documentId_userId: { documentId: accessRequest.documentId, userId: accessRequest.requesterId },
            },
            update: {},
            create: {
              documentId: accessRequest.documentId,
              granteeType: "USER",
              userId: accessRequest.requesterId,
            },
          });
        }
      }
    });

    await logAudit(
      prisma,
      session.user.id,
      status === "APPROVED" ? "ACCESS_REQUEST_APPROVED" : "ACCESS_REQUEST_REJECTED",
      { type: "AccessRequest", id: params.id }
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
