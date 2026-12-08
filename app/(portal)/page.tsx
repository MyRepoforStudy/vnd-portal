import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isHrPlus, listVersionsArg, reviewDueWhere, visibilityWhere } from "@/lib/documents";
import { getTopCategories } from "@/lib/categories";
import { DocumentCard } from "@/components/documents/document-card";
import { CategoryTile } from "@/components/documents/category-tile";

export default async function HomePage() {
  const session = await getServerSession(authOptions);
  const { id: userId, role } = session!.user;
  const hr = isHrPlus(role);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { department: true } });

  const where = visibilityWhere(userId, role, user.department);
  const include = { category: true, versions: listVersionsArg(role) };

  const [recentDocs, reviewDocs, categories, favoriteCount] = await Promise.all([
    prisma.document.findMany({
      where: { ...where, archivedAt: null },
      include,
      orderBy: { updatedAt: "desc" },
      take: 8,
    }),
    // Review deadlines are an HR/compliance concern - not shown to readers.
    hr
      ? prisma.document.findMany({
          where: { ...reviewDueWhere(), archivedAt: null },
          include,
          orderBy: { reviewDueAt: "asc" },
          take: 6,
        })
      : Promise.resolve([]),
    getTopCategories(),
    prisma.favorite.count({ where: { userId } }),
  ]);

  const categoryCounts = await Promise.all(
    categories.map((c) => prisma.document.count({ where: { ...where, categoryId: c.id, archivedAt: null } }))
  );

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-gray-900">Добро пожаловать, {session!.user.name}</h1>
        <p className="mt-1 text-sm text-gray-500">
          База внутренних нормативных документов банка — положения, регламенты, инструкции и порядки.
        </p>
      </div>

      {categories.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">Категории</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c, i) => (
              <CategoryTile key={c.id} name={c.name} slug={c.slug} count={categoryCounts[i]} />
            ))}
          </div>
        </section>
      )}

      {reviewDocs.length > 0 && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400">Требуют пересмотра</h2>
            <a href="/documents?review=due" className="text-sm text-brand-600 hover:underline">
              Все →
            </a>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {reviewDocs.map((doc) => (
              <DocumentCard key={doc.id} doc={doc} forHr={hr} />
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400">
            {/* HR/Admin also see drafts here, so it's not just "published" for them. */}
            {hr ? "Недавно обновлённые" : "Недавно опубликованные"}
          </h2>
          <a href="/documents" className="text-sm text-brand-600 hover:underline">
            Все документы →
          </a>
        </div>
        {recentDocs.length === 0 ? (
          <p className="rounded-lg border border-dashed border-gray-200 p-6 text-center text-sm text-gray-400">
            Пока нет доступных документов.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {recentDocs.map((doc) => (
              <DocumentCard key={doc.id} doc={doc} forHr={hr} />
            ))}
          </div>
        )}
      </section>

      {favoriteCount > 0 && (
        <p className="text-sm text-gray-500">
          У вас {favoriteCount} документ(ов) в{" "}
          <a href="/favorites" className="text-brand-600 hover:underline">
            избранном
          </a>
          .
        </p>
      )}
    </div>
  );
}
