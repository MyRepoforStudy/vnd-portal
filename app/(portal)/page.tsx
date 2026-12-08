import type { Prisma } from "@prisma/client";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isHrPlus, listInclude, reviewDueWhere, visibilityWhere } from "@/lib/documents";
import { countDocumentsPerCategory, getAllCategories } from "@/lib/categories";
import { formatDate, formatTimestampDate, pluralRu } from "@/lib/format";
import { CategoryTile } from "@/components/documents/category-tile";
import { DocumentMiniList } from "@/components/documents/document-mini-list";
import { SearchHero } from "@/components/documents/search-hero";

export default async function HomePage() {
  const session = await getServerSession(authOptions);
  const { id: userId, role } = session!.user;
  const hr = isHrPlus(role);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { department: true } });

  const visible: Prisma.DocumentWhereInput = {
    AND: [visibilityWhere(userId, role, user.department), { archivedAt: null }],
  };
  // "Added"/"popular" are about the library as readers see it - published
  // documents only, for HR/Admin too (their drafts live in the lists).
  const published: Prisma.DocumentWhereInput = { AND: [visible, { versions: { some: { status: "PUBLISHED" } } }] };
  const include = listInclude(role);

  const [categories, recentlyAdded, popular, favorites, recentlyOpened, reviewDocs] = await Promise.all([
    getAllCategories(),
    prisma.document.findMany({
      where: published,
      include,
      orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }],
      take: 6,
    }),
    prisma.document.findMany({
      where: { AND: [published, { views: { some: {} } }] },
      include: { ...include, _count: { select: { views: true } } },
      // Distinct people who opened it, not raw page loads.
      orderBy: [{ views: { _count: "desc" } }, { publishedAt: "desc" }],
      take: 6,
    }),
    prisma.favorite.findMany({
      where: { userId, document: visible },
      include: { document: { include } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.documentView.findMany({
      where: { userId, document: visible },
      include: { document: { include } },
      orderBy: { lastViewedAt: "desc" },
      take: 5,
    }),
    // Review deadlines are an HR/compliance concern - not shown to readers.
    hr
      ? prisma.document.findMany({
          where: { AND: [visible, reviewDueWhere()] },
          include,
          orderBy: { reviewDueAt: "asc" },
          take: 5,
        })
      : Promise.resolve([]),
  ]);

  const counts = await countDocumentsPerCategory(categories, visible);
  const topCategories = categories.filter((c) => !c.parentId);
  const readersOf = new Map(popular.map((d) => [d.id, d._count.views]));

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-xl font-semibold text-gray-900">База внутренних документов</h1>
        <p className="mt-1 text-sm text-gray-500">
          Положения, регламенты, инструкции, формы и другие внутренние документы банка
        </p>
        <div className="mt-5">
          <SearchHero />
        </div>
      </section>

      {topCategories.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">Категории</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {topCategories.map((c) => (
              <CategoryTile
                key={c.id}
                name={c.name}
                slug={c.slug}
                icon={c.icon}
                count={counts.get(c.id) ?? 0}
                subcategories={categories.filter((sub) => sub.parentId === c.id)}
              />
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <DocumentMiniList
            title="Недавно добавленные"
            docs={recentlyAdded}
            moreHref="/documents"
            emptyText="Пока нет опубликованных документов."
            meta={(d) => (d.publishedAt ? `Опубликован ${formatTimestampDate(d.publishedAt)}` : null)}
          />
          <DocumentMiniList
            title="Популярные"
            docs={popular}
            emptyText="Здесь появятся документы, которые чаще всего открывают."
            meta={(d) => {
              const n = readersOf.get(d.id) ?? 0;
              return `Открывали ${n} ${pluralRu(n, ["сотрудник", "сотрудника", "сотрудников"])}`;
            }}
          />
        </div>
        <div className="space-y-6">
          {hr && reviewDocs.length > 0 && (
            <DocumentMiniList
              title="Требуют пересмотра"
              docs={reviewDocs}
              moreHref="/documents?review=due"
              emptyText=""
              meta={(d) => (d.reviewDueAt ? `Срок пересмотра ${formatDate(d.reviewDueAt)}` : null)}
            />
          )}
          <DocumentMiniList
            title="Избранное"
            docs={favorites.map((f) => f.document)}
            moreHref="/favorites"
            emptyText="Добавляйте документы в избранное кнопкой «В избранное»."
          />
          <DocumentMiniList
            title="Недавно открытые"
            docs={recentlyOpened.map((v) => v.document)}
            moreHref="/recent"
            emptyText="Вы ещё не открывали документы."
          />
        </div>
      </div>
    </div>
  );
}
