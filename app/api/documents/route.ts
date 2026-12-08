import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireViewerOrAbove, requireHrOrAdmin, handleApiError, ApiError } from "@/lib/rbac";
import { buildSearchText, listVersionsArg, visibilityWhere } from "@/lib/documents";
import { validateDocumentFile, saveDocumentFile } from "@/lib/storage/local";
import { logAudit } from "@/lib/audit";
import { parseDateOnly } from "@/lib/format";

export async function GET(request: NextRequest) {
  try {
    const session = await requireViewerOrAbove();
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: session.user.id },
      select: { department: true },
    });
    const categoryId = request.nextUrl.searchParams.get("categoryId") ?? undefined;

    const docs = await prisma.document.findMany({
      where: {
        ...visibilityWhere(session.user.id, session.user.role, user.department),
        archivedAt: null,
        ...(categoryId ? { categoryId } : {}),
      },
      include: { category: true, versions: listVersionsArg(session.user.role) },
      orderBy: { updatedAt: "desc" },
    });
    return NextResponse.json(docs);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireHrOrAdmin();
    const formData = await request.formData();

    const title = String(formData.get("title") ?? "").trim();
    const documentNumber = String(formData.get("documentNumber") ?? "").trim() || null;
    const categoryId = String(formData.get("categoryId") ?? "");
    const text = (name: string) => String(formData.get(name) ?? "").trim() || null;
    const description = text("description");
    const keywords = text("keywords");
    const ownerDepartment = text("ownerDepartment");
    const isRestricted = formData.get("isRestricted") === "true";
    const effectiveFrom = parseDateOnly(String(formData.get("effectiveFrom") ?? ""));
    const reviewDueAt = parseDateOnly(String(formData.get("reviewDueAt") ?? ""));
    const file = formData.get("file");

    if (!title) throw new ApiError(400, "Укажите название документа");
    validateDocumentFile(file);

    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) throw new ApiError(400, "Некорректная категория");

    const document = await prisma.document.create({
      data: {
        title,
        documentNumber,
        description,
        keywords,
        ownerDepartment,
        categoryId,
        isRestricted,
        reviewDueAt,
        createdById: session.user.id,
        searchText: buildSearchText({ title, documentNumber, description, keywords, ownerDepartment }),
      },
    });

    const saved = await saveDocumentFile(document.id, file);
    const version = await prisma.documentVersion.create({
      data: {
        documentId: document.id,
        versionNumber: 1,
        title,
        // A version's summary describes what changed in that edition; the
        // first one has nothing to compare against.
        summary: "Первая редакция",
        fileName: saved.fileName,
        filePath: saved.filePath,
        fileSize: saved.fileSize,
        mimeType: saved.mimeType,
        effectiveFrom,
        authorId: session.user.id,
      },
    });

    await logAudit(prisma, session.user.id, "CREATE_DOCUMENT", { type: "Document", id: document.id });
    await logAudit(prisma, session.user.id, "CREATE_VERSION", { type: "DocumentVersion", id: version.id });

    return NextResponse.json(document, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
