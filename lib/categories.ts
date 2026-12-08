import type { Category, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface CategoryTreeItem {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  order: number;
  parentId: string | null;
  children: CategoryTreeItem[];
}

export async function getAllCategories(): Promise<Category[]> {
  return prisma.category.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }] });
}

export async function getTopCategories() {
  return prisma.category.findMany({
    where: { parentId: null },
    orderBy: [{ order: "asc" }, { name: "asc" }],
  });
}

export function buildCategoryTree(all: Category[]): CategoryTreeItem[] {
  const byParent = new Map<string | null, Category[]>();
  for (const c of all) {
    if (!byParent.has(c.parentId)) byParent.set(c.parentId, []);
    byParent.get(c.parentId)!.push(c);
  }
  const build = (parentId: string | null): CategoryTreeItem[] =>
    (byParent.get(parentId) ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      icon: c.icon,
      order: c.order,
      parentId: c.parentId,
      children: build(c.id),
    }));
  return build(null);
}

export async function getCategoryTree(): Promise<CategoryTreeItem[]> {
  return buildCategoryTree(await getAllCategories());
}

/** Every category in tree order, labelled with its full path ("Инструкции › ИТ") - for <select>s. */
export function categoryOptions(all: Category[]): { id: string; name: string }[] {
  const result: { id: string; name: string }[] = [];
  const walk = (nodes: CategoryTreeItem[], prefix: string) => {
    for (const node of nodes) {
      const name = prefix ? `${prefix} › ${node.name}` : node.name;
      result.push({ id: node.id, name });
      walk(node.children, name);
    }
  };
  walk(buildCategoryTree(all), "");
  return result;
}

/** The category itself plus every category nested under it, at any depth. */
export function subtreeIds(all: Pick<Category, "id" | "parentId">[], rootId: string): string[] {
  const result = [rootId];
  for (let i = 0; i < result.length; i++) {
    for (const c of all) if (c.parentId === result[i]) result.push(c.id);
  }
  return result;
}

/** Root-first chain of ancestors ending with the category itself, for breadcrumbs. */
export function categoryPath<T extends Pick<Category, "id" | "parentId">>(all: T[], id: string): T[] {
  const byId = new Map(all.map((c) => [c.id, c]));
  const path: T[] = [];
  let current = byId.get(id);
  while (current && path.length < 20) {
    path.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return path;
}

/**
 * Number of documents matching `where` in each category, *including* its
 * subcategories - a top-level category that only holds subfolders would
 * otherwise show "0 документов". One groupBy for the whole tree.
 */
export async function countDocumentsPerCategory(
  all: Pick<Category, "id" | "parentId">[],
  where: Prisma.DocumentWhereInput
): Promise<Map<string, number>> {
  const rows = await prisma.document.groupBy({ by: ["categoryId"], where, _count: { _all: true } });
  const direct = new Map(rows.map((r) => [r.categoryId, r._count._all]));
  const totals = new Map<string, number>();
  for (const c of all) {
    totals.set(
      c.id,
      subtreeIds(all, c.id).reduce((sum, id) => sum + (direct.get(id) ?? 0), 0)
    );
  }
  return totals;
}
