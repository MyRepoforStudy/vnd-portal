import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireViewerOrAbove, handleApiError, ApiError } from "@/lib/rbac";
import { canAccessDocument } from "@/lib/access-control";
import { readDocumentFile } from "@/lib/storage/local";
import { logAudit } from "@/lib/audit";

// Streams the current PUBLISHED version's file (HR/Admin may pass
// ?versionId= to open a draft/archived version - needed to actually review
// an edition before publishing it). ?inline=1 asks the browser to display a
// PDF instead of saving it; other formats always download, since browsers
// can't render Office files. Every request re-checks the ACL and writes an
// AuditLog entry - this is the only path a document file is ever readable
// from, see lib/storage/local.ts.
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireViewerOrAbove();

    const document = await prisma.document.findUnique({ where: { id: params.id } });
    if (!document) throw new ApiError(404, "Документ не найден");

    const allowed = await canAccessDocument(session.user.id, session.user.role, document);
    if (!allowed) throw new ApiError(403, "Нет доступа к этому документу");

    const isHrPlus = session.user.role === "HR" || session.user.role === "ADMIN";
    // A deleted document's file stays on disk (for HR/Admin and restore) but
    // must not be reachable by readers through an old link.
    if (document.archivedAt && !isHrPlus) throw new ApiError(404, "Документ не найден");
    const versionId = request.nextUrl.searchParams.get("versionId");

    const version = versionId && isHrPlus
      ? await prisma.documentVersion.findFirst({ where: { id: versionId, documentId: document.id } })
      : await prisma.documentVersion.findFirst({
          where: { documentId: document.id, status: "PUBLISHED" },
        });

    if (!version) throw new ApiError(404, "Опубликованная версия не найдена");

    const inline = request.nextUrl.searchParams.get("inline") === "1" && version.mimeType === "application/pdf";

    const buffer = await readDocumentFile(version.filePath);
    await logAudit(
      prisma,
      session.user.id,
      "DOWNLOAD_DOCUMENT",
      { type: "DocumentVersion", id: version.id },
      inline ? { inline: true } : undefined
    );

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": version.mimeType,
        "Content-Length": String(buffer.length),
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(version.fileName)}`,
        "Cache-Control": "private, no-store",
        // The stored mimeType comes from our own extension allowlist; never
        // let the browser second-guess it from the bytes.
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
