import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { visibilityWhere } from "@/lib/documents";
import { DocumentCard } from "@/components/documents/document-card";
import { FilePlus2 } from "lucide-react";

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: { category?: string };
}) {
  const session = await getServerSession(authOptions);
  const { id: userId, role } = session!.user;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { department: true } });
  const isHrPlus = role === "HR" || role === "ADMIN";

  const category = searchParams.category
    ? await prisma.category.findUnique({ where: { slug: searchParams.category } })
    : null;

  const where = {
    ...visibilityWhere(userId, role, user.department),
    archivedAt: null,
    ...(category ? { categoryId: category.id } : {}),
  };

  const docs = await prisma.document.findMany({
    where,
    include: { category: true, versions: { orderBy: { versionNumber: "desc" }, take: 1 } },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">
            {category ? category.name : "Все документы"}
          </h1>
          <p className="text-sm text-gray-500">{docs.length} документ(ов)</p>
        </div>
        {isHrPlus && (
          <Link
            href="/documents/new"
            className="flex items-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            Новый документ
          </Link>
        )}
      </div>

      {docs.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-200 p-6 text-center text-sm text-gray-400">
          Документы не найдены.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {docs.map((doc) => (
            <DocumentCard
              key={doc.id}
              doc={{ ...doc, currentStatus: doc.versions[0]?.status ?? null }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
