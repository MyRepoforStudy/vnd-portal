import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { isHrPlus } from "@/lib/documents";
import { categoryOptions, getAllCategories } from "@/lib/categories";
import { CategoryForm } from "@/components/categories/category-form";

export default async function NewCategoryPage() {
  const session = await getServerSession(authOptions);
  if (!isHrPlus(session!.user.role)) {
    redirect("/categories");
  }

  const categories = await getAllCategories();

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-lg font-semibold text-gray-900">Новая категория</h1>
      <CategoryForm parents={categoryOptions(categories)} />
    </div>
  );
}
