import Link from "next/link";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import { Pencil, Plus } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isHrPlus, visibilityWhere } from "@/lib/documents";
import { buildCategoryTree, countDocumentsPerCategory, getAllCategories, type CategoryTreeItem } from "@/lib/categories";
import { CategoryIcon } from "@/lib/category-icons";

function CategoryNode({
  node,
  depth,
  counts,
  canEdit,
  inheritedIcon,
}: {
  node: CategoryTreeItem;
  depth: number;
  counts: Map<string, number>;
  canEdit: boolean;
  inheritedIcon: string | null;
}) {
  const icon = node.icon ?? inheritedIcon;
  return (
    <>
      <div className="group flex items-center gap-2 pr-3 hover:bg-gray-50" style={{ paddingLeft: `${12 + depth * 24}px` }}>
        <Link href={`/documents?category=${node.slug}`} className="flex min-w-0 flex-1 items-center gap-2 py-2 text-sm">
          <CategoryIcon icon={icon} className={`h-4 w-4 shrink-0 ${depth === 0 ? "text-brand-600" : "text-gray-400"}`} />
          <span className={`truncate ${depth === 0 ? "font-medium text-gray-900" : "text-gray-700"}`}>{node.name}</span>
          <span className="text-xs text-gray-400">{counts.get(node.id) ?? 0}</span>
        </Link>
        {canEdit && (
          <Link
            href={`/categories/${node.id}/edit`}
            className="rounded p-1 text-gray-300 hover:bg-gray-100 hover:text-gray-700 group-hover:text-gray-500"
            aria-label={`Изменить категорию «${node.name}»`}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>
      {node.children.map((child) => (
        <CategoryNode
          key={child.id}
          node={child}
          depth={depth + 1}
          counts={counts}
          canEdit={canEdit}
          inheritedIcon={icon}
        />
      ))}
    </>
  );
}

export default async function CategoriesPage() {
  const session = await getServerSession(authOptions);
  const { id: userId, role } = session!.user;
  const hr = isHrPlus(role);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { department: true } });

  const categories = await getAllCategories();
  const visible: Prisma.DocumentWhereInput = {
    AND: [visibilityWhere(userId, role, user.department), { archivedAt: null }],
  };
  const counts = await countDocumentsPerCategory(categories, visible);
  const tree = buildCategoryTree(categories);

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Категории</h1>
        {hr && (
          <Link
            href="/categories/new"
            className="flex items-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Новая категория
          </Link>
        )}
      </div>
      <div className="rounded-lg border border-gray-200 bg-white py-2">
        {tree.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-gray-400">Категории ещё не созданы.</p>
        ) : (
          tree.map((node) => (
            <CategoryNode key={node.id} node={node} depth={0} counts={counts} canEdit={hr} inheritedIcon={null} />
          ))
        )}
      </div>
    </div>
  );
}
