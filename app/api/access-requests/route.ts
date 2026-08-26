import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession, handleApiError, ApiError } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

const createSchema = z.object({
  type: z.enum(["ROLE_GRANT", "DOCUMENT_ACCESS"]),
  documentId: z.string().optional(),
  message: z.string().max(1000).optional(),
});

// Self-service is deliberately narrow: a NONE user may only ever request the
// baseline VIEWER role (never HR/ADMIN - those are Admin-assigned only via
// /admin/users), and a VIEWER may only request access to one specific
// restricted document at a time.
export async function POST(request: NextRequest) {
  try {
    const session = await requireSession();
    const body = createSchema.parse(await request.json());

    if (body.type === "ROLE_GRANT") {
      if (session.user.role !== "NONE") {
        throw new ApiError(400, "У вас уже есть доступ");
      }
      const existing = await prisma.accessRequest.findFirst({
        where: { requesterId: session.user.id, type: "ROLE_GRANT", status: "PENDING" },
      });
      if (existing) {
        throw new ApiError(409, "Заявка уже отправлена и ожидает решения");
      }
    } else {
      if (session.user.role === "NONE") {
        throw new ApiError(403, "Сначала получите базовый доступ");
      }
      if (!body.documentId) {
        throw new ApiError(400, "Не указан документ");
      }
      const document = await prisma.document.findUnique({ where: { id: body.documentId } });
      if (!document) {
        throw new ApiError(404, "Документ не найден");
      }
    }

    const created = await prisma.accessRequest.create({
      data: {
        type: body.type,
        requesterId: session.user.id,
        documentId: body.type === "DOCUMENT_ACCESS" ? body.documentId : undefined,
        requestedRole: body.type === "ROLE_GRANT" ? "VIEWER" : undefined,
        message: body.message,
      },
    });

    await logAudit(prisma, session.user.id, "ACCESS_REQUEST_CREATED", { type: "AccessRequest", id: created.id });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function GET() {
  try {
    const session = await requireSession();
    const requests = await prisma.accessRequest.findMany({
      where: { requesterId: session.user.id },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json(requests);
  } catch (error) {
    return handleApiError(error);
  }
}
