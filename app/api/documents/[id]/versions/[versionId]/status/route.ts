import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireHrOrAdmin, handleApiError, ApiError } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { transitionVersion } from "@/lib/document-state-machine";

const schema = z.object({
  action: z.enum(["submit", "publish", "reject", "discard", "archive"]),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string; versionId: string } }
) {
  try {
    const session = await requireHrOrAdmin();
    const { action } = schema.parse(await request.json());

    const version = await prisma.documentVersion.findFirst({
      where: { id: params.versionId, documentId: params.id },
    });
    if (!version) throw new ApiError(404, "Версия не найдена");

    const updated = await transitionVersion(params.versionId, action, session.user.id);
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
