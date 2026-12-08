import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireHrOrAdmin, handleApiError, ApiError } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { CATEGORY_ICONS } from "@/lib/category-icons";
import { subtreeIds } from "@/lib/categories";
import { pluralRu } from "@/lib/format";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  // null = move to the top level
  parentId: z.string().nullable().optional(),
  icon: z
    .string()
    .refine((key) => key in CATEGORY_ICONS, "Неизвестная иконка")
    .nullable()
    .optional(),
  order: z.number().int().min(0).max(10_000).optional(),
});

// The slug is never changed on rename, so existing links to the category keep working.
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireHrOrAdmin();
    const data = patchSchema.parse(await request.json());

    const all = await prisma.category.findMany({ select: { id: true, parentId: true } });
    if (!all.some((c) => c.id === params.id)) throw new ApiError(404, "Категория не найдена");

    if (data.parentId) {
      if (!all.some((c) => c.id === data.parentId)) throw new ApiError(400, "Родительская категория не найдена");
      // Moving a category under itself or one of its own subcategories would
      // detach that whole branch from the tree.
      if (subtreeIds(all, params.id).includes(data.parentId)) {
        throw new ApiError(400, "Нельзя вложить категорию в саму себя или в её подкатегорию");
      }
    }

    const category = await prisma.category.update({ where: { id: params.id }, data });
    await logAudit(prisma, session.user.id, "UPDATE_CATEGORY", { type: "Category", id: params.id });
    return NextResponse.json(category);
  } catch (error) {
    return handleApiError(error);
  }
}

/** Only empty categories can be deleted - documents are moved out first, never deleted along with a folder. */
export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireHrOrAdmin();
    const category = await prisma.category.findUnique({
      where: { id: params.id },
      include: { _count: { select: { children: true, documents: true } } },
    });
    if (!category) throw new ApiError(404, "Категория не найдена");
    if (category._count.children > 0) {
      throw new ApiError(409, "В категории есть подкатегории — сначала перенесите или удалите их");
    }
    if (category._count.documents > 0) {
      // Includes deleted documents: they still reference the category.
      const n = category._count.documents;
      throw new ApiError(
        409,
        `В категории ${n} ${pluralRu(n, ["документ", "документа", "документов"])} (считая удалённые) — сначала перенесите их в другую категорию`
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.category.delete({ where: { id: params.id } });
      await logAudit(tx, session.user.id, "DELETE_CATEGORY", { type: "Category", id: params.id }, { name: category.name });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
