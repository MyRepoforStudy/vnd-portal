import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect, notFound } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isHrPlus, pickDisplayVersion } from "@/lib/documents";
import { categoryOptions, getAllCategories } from "@/lib/categories";
import { getDepartmentSuggestions } from "@/lib/departments";
import { toDateInputValue } from "@/lib/format";
import { DocumentEditForm } from "@/components/documents/document-edit-form";
import { DocumentAccessManager } from "@/components/documents/document-access-manager";

export default async function EditDocumentPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!isHrPlus(session!.user.role)) {
    redirect(`/documents/${params.id}`);
  }

  const [doc, categories, departments, candidates] = await Promise.all([
    prisma.document.findUnique({
      where: { id: params.id },
      include: {
        versions: { select: { id: true, status: true, versionNumber: true, effectiveFrom: true } },
        access: {
          include: { user: { select: { fullName: true, ldapUid: true } } },
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    getAllCategories(),
    getDepartmentSuggestions(),
    // HR/Admin already see every document, so they're never grant targets.
    prisma.user.findMany({
      where: { role: { in: ["NONE", "VIEWER"] } },
      select: { ldapUid: true, fullName: true, department: true },
      orderBy: { fullName: "asc" },
    }),
  ]);
  if (!doc) notFound();
  // A deleted document is restored from its page first, then edited.
  if (doc.archivedAt) redirect(`/documents/${doc.id}`);

  const currentVersion = pickDisplayVersion(doc.versions);

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Link href={`/documents/${doc.id}`} className="text-sm text-brand-600 hover:underline">
          ← К документу
        </Link>
        <h1 className="mt-1 text-lg font-semibold text-gray-900">Редактирование: {doc.title}</h1>
      </div>
      <DocumentEditForm
        documentId={doc.id}
        categories={categoryOptions(categories)}
        departments={departments}
        initial={{
          title: doc.title,
          description: doc.description,
          keywords: doc.keywords,
          ownerDepartment: doc.ownerDepartment,
          documentNumber: doc.documentNumber,
          categoryId: doc.categoryId,
          isRestricted: doc.isRestricted,
          reviewDueAt: toDateInputValue(doc.reviewDueAt),
          effectiveFrom: toDateInputValue(currentVersion?.effectiveFrom),
          currentVersionNumber: currentVersion?.versionNumber ?? null,
        }}
      />
      <DocumentAccessManager
        documentId={doc.id}
        isRestricted={doc.isRestricted}
        grants={doc.access}
        departments={departments}
        users={candidates}
      />
    </div>
  );
}
