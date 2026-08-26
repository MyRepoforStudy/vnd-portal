import Link from "next/link";
import { FolderTree } from "lucide-react";

export function CategoryTile({ name, slug, count }: { name: string; slug: string; count: number }) {
  return (
    <Link
      href={`/documents?category=${slug}`}
      className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm transition hover:border-brand-300 hover:shadow"
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600">
        <FolderTree className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-gray-900">{name}</p>
        <p className="text-xs text-gray-500">{count} документ(ов)</p>
      </div>
    </Link>
  );
}
