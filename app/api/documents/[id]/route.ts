import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireViewerOrAbove, requireHrOrAdmin, handleApiError, ApiError } from "@/lib/rbac";
import { buildSearchText, isHrPlus, pickDisplayVersion, visibilityWhere } from "@/lib/documents";
import { logAudit } from "@/lib/audit";
import { parseDateOnly } from "@/lib/format";

// "" or null clears the date; omitted leaves it unchanged.
const dateField = z
  .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Дата в формате ГГГГ-ММ-ДД"), z.literal("")])
  .nullable()
  .optional();

// Optional free text: "" clears it, omitted leaves it unchanged.
const textField = (max: number) => z.string().trim().max(max).nullable().optional();

const patchSchema = z.object({
  title: z.string().trim().min(1, "Укажите название").max(500).optional(),
  documentNumber: textField(200),
  description: textField(5000),
  keywords: textField(1000),
  ownerDepartment: textField(200),
  categoryId: z.string().min(1).optional(),
  isRestricted: z.boolean().optional(),
  reviewDueAt: dateField,
  /** Applies to the current edition: the published version if any, else the newest draft. */
  effectiveFrom: dateField,
});

const toDate = (value: string | null | undefined) => (value === undefined ? undefined : parseDateOnly(value));
const toText = (value: string | null | undefined) => (value === undefined ? undefined : value || null);

export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireViewerOrAbove();
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: session.user.id },
      select: { department: true },
    });
    const doc = await prisma.document.findFirst({
      where: { AND: [{ id: params.id }, visibilityWhere(session.user.id, session.user.role, user.department)] },
      include: {
        category: true,
        // Drafts, versions under review and archived editions are HR/Admin-only.
        versions: isHrPlus(session.user.role)
          ? { orderBy: { versionNumber: "desc" } }
          : { where: { status: "PUBLISHED" } },
      },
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
    const body = patchSchema.parse(await request.json());

    const existing = await prisma.document.findUnique({
      where: { id: params.id },
      include: { versions: { select: { id: true, status: true, versionNumber: true } } },
    });
    if (!existing) throw new ApiError(404, "Документ не найден");

    if (body.categoryId) {
      const category = await prisma.category.findUnique({ where: { id: body.categoryId } });
      if (!category) throw new ApiError(400, "Некорректная категория");
    }

    const data = {
      title: body.title,
      documentNumber: toText(body.documentNumber),
      description: toText(body.description),
      keywords: toText(body.keywords),
      ownerDepartment: toText(body.ownerDepartment),
      categoryId: body.categoryId,
      isRestricted: body.isRestricted,
      reviewDueAt: toDate(body.reviewDueAt),
    };
    const merged = { ...existing, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)) };
    const displayVersion = pickDisplayVersion(existing.versions);

    const updated = await prisma.$transaction(async (tx) => {
      const doc = await tx.document.update({
        where: { id: params.id },
        data: { ...data, searchText: buildSearchText(merged) },
      });
      if (displayVersion && (body.effectiveFrom !== undefined || body.title !== undefined)) {
        await tx.documentVersion.update({
          where: { id: displayVersion.id },
          data: {
            effectiveFrom: toDate(body.effectiveFrom),
            // Publishing copies the edition's title onto the document, so a
            // rename must reach the current edition too or the next
            // publication would undo it.
            title: body.title,
          },
        });
      }
      const changed = Object.entries(body)
        .filter(([, value]) => value !== undefined)
        .map(([field]) => field);
      await logAudit(tx, session.user.id, "UPDATE_DOCUMENT", { type: "Document", id: params.id }, { changed });
      return doc;
    });

    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * Soft delete: hides the document from every list, search and reader, but
 * keeps the row, its versions, files and audit trail - a regulatory
 * registry has to be able to show what was in force when. HR/Admin can
 * restore it (POST ./restore).
 */
export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireHrOrAdmin();
    const existing = await prisma.document.findUnique({ where: { id: params.id }, select: { archivedAt: true } });
    if (!existing) throw new ApiError(404, "Документ не найден");
    if (existing.archivedAt) throw new ApiError(400, "Документ уже удалён");

    await prisma.$transaction(async (tx) => {
      await tx.document.update({ where: { id: params.id }, data: { archivedAt: new Date() } });
      await logAudit(tx, session.user.id, "DELETE_DOCUMENT", { type: "Document", id: params.id });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
