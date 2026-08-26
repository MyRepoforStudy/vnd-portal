import { getServerSession } from "next-auth";
import { redirect, notFound } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DocumentEditForm } from "@/components/documents/document-edit-form";

export default async function EditDocumentPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (session!.user.role !== "HR" && session!.user.role !== "ADMIN") {
    redirect(`/documents/${params.id}`);
  }

  const [doc, categories] = await Promise.all([
    prisma.document.findUnique({ where: { id: params.id } }),
    prisma.category.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }] }),
  ]);
  if (!doc) notFound();

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-lg font-semibold text-gray-900">Редактирование: {doc.title}</h1>
      <DocumentEditForm
        documentId={doc.id}
        categories={categories}
        initial={{ documentNumber: doc.documentNumber, categoryId: doc.categoryId, isRestricted: doc.isRestricted }}
      />
    </div>
  );
}
