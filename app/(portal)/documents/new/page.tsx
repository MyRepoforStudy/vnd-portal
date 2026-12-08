import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { isHrPlus } from "@/lib/documents";
import { categoryOptions, getAllCategories } from "@/lib/categories";
import { getDepartmentSuggestions } from "@/lib/departments";
import { DocumentCreateForm } from "@/components/documents/document-create-form";

export default async function NewDocumentPage({ searchParams }: { searchParams: { category?: string } }) {
  const session = await getServerSession(authOptions);
  if (!isHrPlus(session!.user.role)) {
    redirect("/documents");
  }

  const [categories, departments] = await Promise.all([getAllCategories(), getDepartmentSuggestions()]);
  // Opened from a category page: preselect that category.
  const defaultCategoryId = categories.some((c) => c.id === searchParams.category) ? searchParams.category : undefined;

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-lg font-semibold text-gray-900">Новый документ</h1>
      <DocumentCreateForm
        categories={categoryOptions(categories)}
        departments={departments}
        defaultCategoryId={defaultCategoryId}
      />
    </div>
  );
}
