import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  isHrPlus,
  listFilterWhere,
  listInclude,
  listOrderBy,
  parseView,
  VIEW_COOKIE,
  type ListParams,
} from "@/lib/documents";
import { searchDocumentIds } from "@/lib/search";
import { getAllCategories, subtreeIds } from "@/lib/categories";
import { pluralRu } from "@/lib/format";
import { DocumentList } from "@/components/documents/document-list";
import { ListControls } from "@/components/documents/list-controls";
import { SearchHero } from "@/components/documents/search-hero";
import { SearchCategoryFilter } from "@/components/documents/search-category-filter";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: ListParams & { q?: string; category?: string };
}) {
  const session = await getServerSession(authOptions);
  const { id: userId, role } = session!.user;
  const hr = isHrPlus(role);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { department: true } });

  const query = (searchParams.q ?? "").trim();
  // Visibility is applied inside searchDocumentIds; filters narrow the hits further.
  const ids = query ? await searchDocumentIds(query, { userId, role, department: user.department }) : [];

  const categories = await getAllCategories();
  const category = searchParams.category ? categories.find((c) => c.slug === searchParams.category) : undefined;
  const hitsWhere: Prisma.DocumentWhereInput = {
    AND: [{ id: { in: ids } }, category ? { categoryId: { in: subtreeIds(categories, category.id) } } : {}],
  };

  const relevance = !searchParams.sort || searchParams.sort === "relevance";
  const [unordered, hitDepartments, hitCategories] = ids.length
    ? await Promise.all([
        prisma.document.findMany({
          where: { AND: [hitsWhere, listFilterWhere(searchParams, role)] },
          include: listInclude(role),
          orderBy: relevance ? undefined : listOrderBy(searchParams.sort),
        }),
        prisma.document.findMany({
          where: { id: { in: ids }, ownerDepartment: { not: null } },
          distinct: ["ownerDepartment"],
          select: { ownerDepartment: true },
        }),
        prisma.document.findMany({ where: { id: { in: ids } }, distinct: ["categoryId"], select: { categoryId: true } }),
      ])
    : [[], [], []];

  // Keep the search's own ranking unless another sort was chosen.
  const rank = new Map(ids.map((id, i) => [id, i]));
  const docs = relevance ? [...unordered].sort((a, b) => rank.get(a.id)! - rank.get(b.id)!) : unordered;

  // Only categories (and their ancestors) that actually contain hits are offered as filters.
  const hitCategoryIds = new Set(hitCategories.map((c) => c.categoryId));
  const categoryOptions = categories
    .filter((c) => subtreeIds(categories, c.id).some((id) => hitCategoryIds.has(id)))
    .map((c) => ({
      slug: c.slug,
      name: c.parentId ? `${categories.find((p) => p.id === c.parentId)?.name ?? ""} › ${c.name}` : c.name,
    }));
  const departments = hitDepartments
    .map((d) => d.ownerDepartment!)
    .sort((a, b) => a.localeCompare(b, "ru"));
  const view = parseView(searchParams.view, cookies().get(VIEW_COOKIE)?.value);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="mb-3 text-lg font-semibold text-gray-900">Поиск документов</h1>
        <SearchHero defaultValue={query} />
      </div>

      {query ? (
        <>
          <p className="text-sm text-gray-500">
            По запросу «{query}» найдено {docs.length}{" "}
            {pluralRu(docs.length, ["документ", "документа", "документов"])}
          </p>
          {ids.length > 0 && (
            <div className="space-y-3">
              {categoryOptions.length > 1 && <SearchCategoryFilter options={categoryOptions} />}
              <ListControls view={view} departments={departments} forHr={hr} relevanceSort />
            </div>
          )}
          <DocumentList
            docs={docs}
            view={view}
            forHr={hr}
            emptyText="Ничего не найдено. Попробуйте другой запрос или начало слова."
          />
        </>
      ) : (
        <p className="text-sm text-gray-500">
          Ищите по названию, номеру документа, категории, подразделению или ключевым словам.
        </p>
      )}
    </div>
  );
}
