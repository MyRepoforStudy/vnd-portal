import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireHrOrAdmin, handleApiError, ApiError } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

const grantSchema = z.discriminatedUnion("granteeType", [
  z.object({ granteeType: z.literal("DEPARTMENT"), department: z.string().trim().min(1).max(200) }),
  z.object({ granteeType: z.literal("USER"), ldapUid: z.string().trim().min(1).max(200) }),
]);

async function requireDocument(id: string) {
  const document = await prisma.document.findUnique({ where: { id }, select: { id: true } });
  if (!document) throw new ApiError(404, "Документ не найден");
  return document;
}

/** Explicit grants on a restricted document. Managed by HR/Admin - the same people who author documents. */
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireHrOrAdmin();
    await requireDocument(params.id);
    const grants = await prisma.documentAccess.findMany({
      where: { documentId: params.id },
      include: { user: { select: { fullName: true, ldapUid: true, department: true } } },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json(grants);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireHrOrAdmin();
    await requireDocument(params.id);
    const body = grantSchema.parse(await request.json());

    if (body.granteeType === "DEPARTMENT") {
      const existing = await prisma.documentAccess.findUnique({
        where: { documentId_department: { documentId: params.id, department: body.department } },
      });
      if (existing) throw new ApiError(409, `Отдел «${body.department}» уже имеет доступ`);

      const grant = await prisma.documentAccess.create({
        data: { documentId: params.id, granteeType: "DEPARTMENT", department: body.department },
      });
      await logAudit(
        prisma,
        session.user.id,
        "GRANT_DOCUMENT_ACCESS",
        { type: "Document", id: params.id },
        { granteeType: "DEPARTMENT", department: body.department }
      );
      return NextResponse.json(grant, { status: 201 });
    }

    // Only people who have signed in at least once exist as Users - for
    // anyone else, a department grant is the way to go.
    const user = await prisma.user.findUnique({ where: { ldapUid: body.ldapUid } });
    if (!user) {
      throw new ApiError(404, `Сотрудник «${body.ldapUid}» ещё ни разу не входил в систему`);
    }
    const existing = await prisma.documentAccess.findUnique({
      where: { documentId_userId: { documentId: params.id, userId: user.id } },
    });
    if (existing) throw new ApiError(409, `${user.fullName} уже имеет доступ`);

    const grant = await prisma.documentAccess.create({
      data: { documentId: params.id, granteeType: "USER", userId: user.id },
    });
    await logAudit(
      prisma,
      session.user.id,
      "GRANT_DOCUMENT_ACCESS",
      { type: "Document", id: params.id },
      { granteeType: "USER", ldapUid: user.ldapUid, fullName: user.fullName }
    );
    return NextResponse.json(grant, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
