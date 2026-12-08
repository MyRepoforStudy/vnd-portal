import Link from "next/link";
import { CategoryIcon } from "@/lib/category-icons";
import { pluralRu } from "@/lib/format";

export function CategoryTile({
  name,
  slug,
  icon,
  count,
  subcategories,
}: {
  name: string;
  slug: string;
  icon: string | null;
  count: number;
  subcategories: { name: string; slug: string }[];
}) {
  return (
    <div className="flex flex-col rounded-lg border border-gray-200 bg-white p-4 shadow-sm transition hover:border-brand-300 hover:shadow">
      <Link href={`/documents?category=${slug}`} className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600">
          <CategoryIcon icon={icon} className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-900">{name}</p>
          <p className="text-xs text-gray-500">
            {count} {pluralRu(count, ["документ", "документа", "документов"])}
          </p>
        </div>
      </Link>
      {subcategories.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5 pl-[3.25rem]">
          {subcategories.map((sub) => (
            <Link
              key={sub.slug}
              href={`/documents?category=${sub.slug}`}
              className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600 hover:bg-brand-50 hover:text-brand-700"
            >
              {sub.name}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
