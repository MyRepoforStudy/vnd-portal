import Link from "next/link";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import { FilePlus2 } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  isHrPlus,
  listFilterWhere,
  listInclude,
  listOrderBy,
  parseView,
  REVIEW_SOON_DAYS,
  reviewDueWhere,
  VIEW_COOKIE,
  visibilityWhere,
  type ListParams,
} from "@/lib/documents";
import { categoryPath, countDocumentsPerCategory, getAllCategories, subtreeIds } from "@/lib/categories";
import { getOwnerDepartments } from "@/lib/departments";
import { CategoryIcon } from "@/lib/category-icons";
import { pluralRu } from "@/lib/format";
import { DocumentList } from "@/components/documents/document-list";
import { ListControls } from "@/components/documents/list-controls";

/**
 * One page for "all documents", a category (with everything in its
 * subcategories), and the HR/Admin views "due for review" and "deleted".
 */
export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: ListParams & { category?: string; review?: string; deleted?: string };
}) {
  const session = await getServerSession(authOptions);
  const { id: userId, role } = session!.user;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { department: true } });
  const hr = isHrPlus(role);
  // HR/Admin-only views - ignored for everyone else.
  const reviewDue = hr && searchParams.review === "due";
  const deleted = hr && searchParams.deleted === "1";

  const categories = await getAllCategories();
  const category = searchParams.category ? categories.find((c) => c.slug === searchParams.category) : undefined;

  const scope: Prisma.DocumentWhereInput = {
    AND: [
      visibilityWhere(userId, role, user.department),
      deleted ? { archivedAt: { not: null } } : { archivedAt: null },
      category ? { categoryId: { in: subtreeIds(categories, category.id) } } : {},
      reviewDue ? reviewDueWhere() : {},
    ],
  };

  const [docs, departments, counts] = await Promise.all([
    prisma.document.findMany({
      where: { AND: [scope, listFilterWhere(searchParams, role)] },
      include: listInclude(role),
      orderBy: reviewDue && !searchParams.sort ? [{ reviewDueAt: "asc" }] : listOrderBy(searchParams.sort),
    }),
    getOwnerDepartments(scope),
    category ? countDocumentsPerCategory(categories, scope) : Promise.resolve(new Map<string, number>()),
  ]);

  const view = parseView(searchParams.view, cookies().get(VIEW_COOKIE)?.value);
  const path = category ? categoryPath(categories, category.id) : [];
  const subcategories = category ? categories.filter((c) => c.parentId === category.id) : [];
  const title = deleted
    ? "Удалённые документы"
    : reviewDue
      ? "Требуют пересмотра"
      : category
        ? category.name
        : "Все документы";

  return (
    <div className="space-y-5">
      {category && (
        <nav aria-label="Путь" className="flex flex-wrap items-center gap-1 text-sm text-gray-500">
          <Link href="/documents" className="hover:text-brand-600">
            Все документы
          </Link>
          {path.map((c) => (
            <span key={c.id} className="flex items-center gap-1">
              <span aria-hidden="true">›</span>
              {c.id === category.id ? (
                <span className="text-gray-900">{c.name}</span>
              ) : (
                <Link href={`/documents?category=${c.slug}`} className="hover:text-brand-600">
                  {c.name}
                </Link>
              )}
            </span>
          ))}
        </nav>
      )}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {category && (
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-50 text-brand-600">
              <CategoryIcon icon={category.icon ?? path[0]?.icon} className="h-5 w-5" />
            </div>
          )}
          <div>
            <h1 className="text-lg font-semibold text-gray-900">{title}</h1>
            <p className="text-sm text-gray-500">
              {docs.length} {pluralRu(docs.length, ["документ", "документа", "документов"])}
              {reviewDue && ` — срок пересмотра истёк или наступает в ближайшие ${REVIEW_SOON_DAYS} дней`}
              {deleted && " — скрыты из всех разделов; откройте документ, чтобы восстановить"}
            </p>
          </div>
        </div>
        {hr && (
          <div className="flex flex-wrap items-center gap-2">
            {!category && (
              <>
                <Link
                  href={reviewDue ? "/documents" : "/documents?review=due"}
                  className="rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                >
                  {reviewDue ? "Все документы" : "Требуют пересмотра"}
                </Link>
                <Link
                  href={deleted ? "/documents" : "/documents?deleted=1"}
                  className="rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                >
                  {deleted ? "Все документы" : "Удалённые"}
                </Link>
              </>
            )}
            <Link
              href={category ? `/documents/new?category=${category.id}` : "/documents/new"}
              className="flex items-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              Новый документ
            </Link>
          </div>
        )}
      </div>

      {subcategories.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {subcategories.map((sub) => (
            <Link
              key={sub.id}
              href={`/documents?category=${sub.slug}`}
              className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 shadow-sm hover:border-brand-300"
            >
              <CategoryIcon icon={sub.icon ?? category?.icon} className="h-4 w-4 text-brand-600" />
              {sub.name}
              <span className="text-xs text-gray-400">{counts.get(sub.id) ?? 0}</span>
            </Link>
          ))}
        </div>
      )}

      <ListControls view={view} departments={departments} forHr={hr} />

      <DocumentList
        docs={docs}
        view={view}
        forHr={hr}
        emptyText={
          reviewDue
            ? "Нет документов с истекающим сроком пересмотра."
            : deleted
              ? "Удалённых документов нет."
              : "Документы не найдены."
        }
      />
    </div>
  );
}
