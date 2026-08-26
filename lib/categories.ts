import { prisma } from "@/lib/prisma";

export interface CategoryTreeItem {
  id: string;
  name: string;
  slug: string;
  order: number;
  children: CategoryTreeItem[];
}

export async function getTopCategories() {
  return prisma.category.findMany({
    where: { parentId: null },
    orderBy: [{ order: "asc" }, { name: "asc" }],
  });
}

export async function getCategoryTree(): Promise<CategoryTreeItem[]> {
  const all = await prisma.category.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }] });
  const byParent = new Map<string | null, typeof all>();
  for (const c of all) {
    const key = c.parentId;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key)!.push(c);
  }
  function build(parentId: string | null): CategoryTreeItem[] {
    return (byParent.get(parentId) ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      order: c.order,
      children: build(c.id),
    }));
  }
  return build(null);
}
