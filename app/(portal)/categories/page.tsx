import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCategoryTree, type CategoryTreeItem } from "@/lib/categories";
import { FolderTree, Plus } from "lucide-react";

function CategoryNode({ node, depth }: { node: CategoryTreeItem; depth: number }) {
  return (
    <>
      <Link
        href={`/documents?category=${node.slug}`}
        className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
        style={{ paddingLeft: `${12 + depth * 20}px` }}
      >
        <FolderTree className="h-4 w-4 text-gray-400" aria-hidden="true" />
        {node.name}
      </Link>
      {node.children.map((child) => (
        <CategoryNode key={child.id} node={child} depth={depth + 1} />
      ))}
    </>
  );
}

export default async function CategoriesPage() {
  const session = await getServerSession(authOptions);
  const isHrPlus = session!.user.role === "HR" || session!.user.role === "ADMIN";
  const tree = await getCategoryTree();

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Категории</h1>
        {isHrPlus && (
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
          tree.map((node) => <CategoryNode key={node.id} node={node} depth={0} />)
        )}
      </div>
    </div>
  );
}
