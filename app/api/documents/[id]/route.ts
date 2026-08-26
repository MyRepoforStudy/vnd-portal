import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireViewerOrAbove, requireHrOrAdmin, handleApiError, ApiError } from "@/lib/rbac";
import { visibilityWhere } from "@/lib/documents";
import { logAudit } from "@/lib/audit";

const patchSchema = z.object({
  documentNumber: z.string().max(200).nullable().optional(),
  categoryId: z.string().min(1).optional(),
  isRestricted: z.boolean().optional(),
});

export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireViewerOrAbove();
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: session.user.id },
      select: { department: true },
    });
    const doc = await prisma.document.findFirst({
      where: { id: params.id, ...visibilityWhere(session.user.id, session.user.role, user.department) },
      include: { category: true, versions: { orderBy: { versionNumber: "desc" } } },
    });
    if (!doc) throw new ApiError(404, "Документ не найден");
    return NextResponse.json(doc);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireHrOrAdmin();
    const data = patchSchema.parse(await request.json());

    if (data.categoryId) {
      const category = await prisma.category.findUnique({ where: { id: data.categoryId } });
      if (!category) throw new ApiError(400, "Некорректная категория");
    }

    const updated = await prisma.document.update({ where: { id: params.id }, data });
    await logAudit(prisma, session.user.id, "UPDATE_DOCUMENT", { type: "Document", id: params.id });
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
