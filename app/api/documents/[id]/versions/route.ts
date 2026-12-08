import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireHrOrAdmin, handleApiError, ApiError } from "@/lib/rbac";
import { validateDocumentFile, saveDocumentFile } from "@/lib/storage/local";
import { logAudit } from "@/lib/audit";
import { parseDateOnly } from "@/lib/format";

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireHrOrAdmin();

    const document = await prisma.document.findUnique({ where: { id: params.id } });
    if (!document) throw new ApiError(404, "Документ не найден");

    const formData = await request.formData();
    const title = String(formData.get("title") ?? "").trim();
    const summary = String(formData.get("summary") ?? "").trim() || null;
    const effectiveFrom = parseDateOnly(String(formData.get("effectiveFrom") ?? ""));
    const file = formData.get("file");

    if (!title) throw new ApiError(400, "Укажите название редакции");
    validateDocumentFile(file);

    const last = await prisma.documentVersion.findFirst({
      where: { documentId: document.id },
      orderBy: { versionNumber: "desc" },
    });
    const versionNumber = (last?.versionNumber ?? 0) + 1;

    const saved = await saveDocumentFile(document.id, file);
    const version = await prisma.documentVersion.create({
      data: {
        documentId: document.id,
        versionNumber,
        title,
        summary,
        fileName: saved.fileName,
        filePath: saved.filePath,
        fileSize: saved.fileSize,
        mimeType: saved.mimeType,
        effectiveFrom,
        authorId: session.user.id,
      },
    });

    await logAudit(prisma, session.user.id, "CREATE_VERSION", { type: "DocumentVersion", id: version.id });

    return NextResponse.json(version, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
