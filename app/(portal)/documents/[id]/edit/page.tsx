import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect, notFound } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isHrPlus, pickDisplayVersion } from "@/lib/documents";
import { toDateInputValue } from "@/lib/format";
import { DocumentEditForm } from "@/components/documents/document-edit-form";
import { DocumentAccessManager } from "@/components/documents/document-access-manager";

export default async function EditDocumentPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!isHrPlus(session!.user.role)) {
    redirect(`/documents/${params.id}`);
  }

  const [doc, categories, userDepartments, grantDepartments, candidates] = await Promise.all([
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
    prisma.category.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }] }),
    prisma.user.findMany({
      where: { department: { not: null } },
      distinct: ["department"],
      select: { department: true },
    }),
    prisma.documentAccess.findMany({
      where: { department: { not: null } },
      distinct: ["department"],
      select: { department: true },
    }),
    // HR/Admin already see every document, so they're never grant targets.
    prisma.user.findMany({
      where: { role: { in: ["NONE", "VIEWER"] } },
      select: { ldapUid: true, fullName: true, department: true },
      orderBy: { fullName: "asc" },
    }),
  ]);
  if (!doc) notFound();

  const currentVersion = pickDisplayVersion(doc.versions);
  const departments = Array.from(
    new Set([...userDepartments, ...grantDepartments].map((d) => d.department!).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "ru"));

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
        categories={categories}
        initial={{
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
