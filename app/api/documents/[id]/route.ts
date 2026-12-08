import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireViewerOrAbove, requireHrOrAdmin, handleApiError, ApiError } from "@/lib/rbac";
import { isHrPlus, pickDisplayVersion, visibilityWhere } from "@/lib/documents";
import { logAudit } from "@/lib/audit";
import { parseDateOnly } from "@/lib/format";

// "" or null clears the date; omitted leaves it unchanged.
const dateField = z
  .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Дата в формате ГГГГ-ММ-ДД"), z.literal("")])
  .nullable()
  .optional();

const patchSchema = z.object({
  documentNumber: z.string().max(200).nullable().optional(),
  categoryId: z.string().min(1).optional(),
  isRestricted: z.boolean().optional(),
  reviewDueAt: dateField,
  /** Applies to the current edition: the published version if any, else the newest draft. */
  effectiveFrom: dateField,
});

const toDate = (value: string | null | undefined) => (value === undefined ? undefined : parseDateOnly(value));

export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireViewerOrAbove();
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: session.user.id },
      select: { department: true },
    });
    const doc = await prisma.document.findFirst({
      where: { id: params.id, ...visibilityWhere(session.user.id, session.user.role, user.department) },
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
    const { effectiveFrom, reviewDueAt, ...rest } = patchSchema.parse(await request.json());

    const existing = await prisma.document.findUnique({
      where: { id: params.id },
      include: { versions: { select: { id: true, status: true, versionNumber: true, summary: true } } },
    });
    if (!existing) throw new ApiError(404, "Документ не найден");

    if (rest.categoryId) {
      const category = await prisma.category.findUnique({ where: { id: rest.categoryId } });
      if (!category) throw new ApiError(400, "Некорректная категория");
    }

    const displayVersion = pickDisplayVersion(existing.versions);
    const documentNumber = rest.documentNumber === undefined ? existing.documentNumber : rest.documentNumber;

    const updated = await prisma.$transaction(async (tx) => {
      const doc = await tx.document.update({
        where: { id: params.id },
        data: {
          ...rest,
          reviewDueAt: toDate(reviewDueAt),
          // The number is part of what full-text search matches on.
          searchText: [existing.title, displayVersion?.summary, documentNumber].filter(Boolean).join(" "),
        },
      });
      if (effectiveFrom !== undefined && displayVersion) {
        await tx.documentVersion.update({
          where: { id: displayVersion.id },
          data: { effectiveFrom: toDate(effectiveFrom) },
        });
      }
      const changed = Object.entries({ ...rest, reviewDueAt, effectiveFrom })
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
