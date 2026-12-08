import Link from "next/link";
import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { isHrPlus } from "@/lib/documents";
import { categoryOptions, getAllCategories, subtreeIds } from "@/lib/categories";
import { CategoryForm } from "@/components/categories/category-form";

export default async function EditCategoryPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!isHrPlus(session!.user.role)) {
    redirect("/categories");
  }

  const categories = await getAllCategories();
  const category = categories.find((c) => c.id === params.id);
  if (!category) notFound();

  // A category can't be moved under itself or its own subcategories.
  const excluded = new Set(subtreeIds(categories, category.id));
  const parents = categoryOptions(categories).filter((c) => !excluded.has(c.id));

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <Link href="/categories" className="text-sm text-brand-600 hover:underline">
          ← Категории
        </Link>
        <h1 className="mt-1 text-lg font-semibold text-gray-900">Категория: {category.name}</h1>
      </div>
      <CategoryForm
        parents={parents}
        category={{
          id: category.id,
          name: category.name,
          icon: category.icon,
          parentId: category.parentId,
          order: category.order,
        }}
      />
    </div>
  );
}
