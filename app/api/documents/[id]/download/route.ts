import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireViewerOrAbove, handleApiError, ApiError } from "@/lib/rbac";
import { canAccessDocument } from "@/lib/access-control";
import { readDocumentFile } from "@/lib/storage/local";
import { logAudit } from "@/lib/audit";

// Streams the current PUBLISHED version's file (HR/Admin may pass
// ?versionId= to preview a draft/archived version they authored). Every
// request re-checks the ACL and writes an AuditLog entry - this is the only
// path a document file is ever readable from, see lib/storage/local.ts.
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireViewerOrAbove();

    const document = await prisma.document.findUnique({ where: { id: params.id } });
    if (!document) throw new ApiError(404, "Документ не найден");

    const allowed = await canAccessDocument(session.user.id, session.user.role, document);
    if (!allowed) throw new ApiError(403, "Нет доступа к этому документу");

    const isHrPlus = session.user.role === "HR" || session.user.role === "ADMIN";
    const versionId = request.nextUrl.searchParams.get("versionId");

    const version = versionId && isHrPlus
      ? await prisma.documentVersion.findFirst({ where: { id: versionId, documentId: document.id } })
      : await prisma.documentVersion.findFirst({
          where: { documentId: document.id, status: "PUBLISHED" },
        });

    if (!version) throw new ApiError(404, "Опубликованная версия не найдена");

    const buffer = await readDocumentFile(version.filePath);
    await logAudit(prisma, session.user.id, "DOWNLOAD_DOCUMENT", { type: "DocumentVersion", id: version.id });

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": version.mimeType,
        "Content-Length": String(version.fileSize),
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(version.fileName)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
