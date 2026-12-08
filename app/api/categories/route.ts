import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireViewerOrAbove, requireHrOrAdmin, handleApiError, ApiError } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { CATEGORY_ICONS } from "@/lib/category-icons";

const createSchema = z.object({
  name: z.string().trim().min(1).max(200),
  parentId: z.string().nullable().optional(),
  icon: z
    .string()
    .refine((key) => key in CATEGORY_ICONS, "Неизвестная иконка")
    .nullable()
    .optional(),
  order: z.number().int().min(0).max(10_000).optional(),
});

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9а-яё]+/gi, "-")
      .replace(/^-+|-+$/g, "") || `category-${Date.now()}`
  );
}

export async function GET() {
  try {
    await requireViewerOrAbove();
    const categories = await prisma.category.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }] });
    return NextResponse.json(categories);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireHrOrAdmin();
    const data = createSchema.parse(await request.json());

    if (data.parentId) {
      const parent = await prisma.category.findUnique({ where: { id: data.parentId } });
      if (!parent) throw new ApiError(400, "Родительская категория не найдена");
    }

    let slug = slugify(data.name);
    if (await prisma.category.findUnique({ where: { slug } })) {
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const category = await prisma.category.create({
      data: {
        name: data.name,
        slug,
        parentId: data.parentId ?? null,
        icon: data.icon ?? null,
        order: data.order ?? 0,
      },
    });
    await logAudit(prisma, session.user.id, "CREATE_CATEGORY", { type: "Category", id: category.id });

    return NextResponse.json(category, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
