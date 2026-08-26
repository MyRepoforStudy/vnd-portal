import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DocumentCreateForm } from "@/components/documents/document-create-form";

export default async function NewDocumentPage() {
  const session = await getServerSession(authOptions);
  if (session!.user.role !== "HR" && session!.user.role !== "ADMIN") {
    redirect("/documents");
  }

  const categories = await prisma.category.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }] });

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-lg font-semibold text-gray-900">Новый документ</h1>
      <DocumentCreateForm categories={categories} />
    </div>
  );
}
