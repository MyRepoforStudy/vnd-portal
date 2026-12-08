import Link from "next/link";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isHrPlus, listVersionsArg, REVIEW_SOON_DAYS, reviewDueWhere, visibilityWhere } from "@/lib/documents";
import { DocumentCard } from "@/components/documents/document-card";
import { FilePlus2 } from "lucide-react";

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: { category?: string; review?: string };
}) {
  const session = await getServerSession(authOptions);
  const { id: userId, role } = session!.user;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { department: true } });
  const hr = isHrPlus(role);
  // ?review=due is an HR/Admin view - ignored for everyone else.
  const reviewDue = hr && searchParams.review === "due";

  const category = searchParams.category
    ? await prisma.category.findUnique({ where: { slug: searchParams.category } })
    : null;

  const where: Prisma.DocumentWhereInput = {
    ...visibilityWhere(userId, role, user.department),
    ...(reviewDue ? reviewDueWhere() : {}),
    archivedAt: null,
    ...(category ? { categoryId: category.id } : {}),
  };

  const docs = await prisma.document.findMany({
    where,
    include: { category: true, versions: listVersionsArg(role) },
    orderBy: reviewDue ? { reviewDueAt: "asc" } : { updatedAt: "desc" },
  });

  const title = reviewDue ? "Требуют пересмотра" : category ? category.name : "Все документы";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">{title}</h1>
          <p className="text-sm text-gray-500">
            {docs.length} документ(ов)
            {reviewDue && ` — срок пересмотра истёк или наступает в ближайшие ${REVIEW_SOON_DAYS} дней`}
          </p>
        </div>
        {hr && (
          <div className="flex items-center gap-2">
            <Link
              href={reviewDue ? "/documents" : "/documents?review=due"}
              className="rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              {reviewDue ? "Все документы" : "Требуют пересмотра"}
            </Link>
            <Link
              href="/documents/new"
              className="flex items-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              Новый документ
            </Link>
          </div>
        )}
      </div>

      {docs.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-200 p-6 text-center text-sm text-gray-400">
          {reviewDue ? "Нет документов с истекающим сроком пересмотра." : "Документы не найдены."}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {docs.map((doc) => (
            <DocumentCard key={doc.id} doc={doc} forHr={hr} />
          ))}
        </div>
      )}
    </div>
  );
}
