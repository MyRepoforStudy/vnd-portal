import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, handleApiError, ApiError } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

const schema = z.object({ role: z.enum(["NONE", "VIEWER", "HR", "ADMIN"]) });

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireAdmin();
    const { role } = schema.parse(await request.json());

    if (params.id === session.user.id) {
      throw new ApiError(400, "Нельзя изменить собственную роль");
    }

    const target = await prisma.user.findUnique({ where: { id: params.id } });
    if (!target) throw new ApiError(404, "Пользователь не найден");

    const updated = await prisma.user.update({ where: { id: params.id }, data: { role } });
    await logAudit(prisma, session.user.id, "ROLE_CHANGE", { type: "User", id: params.id }, {
      from: target.role,
      to: role,
    });

    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
