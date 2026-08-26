import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { visibilityWhere } from "@/lib/documents";
import { getTopCategories } from "@/lib/categories";
import { DocumentCard } from "@/components/documents/document-card";
import { CategoryTile } from "@/components/documents/category-tile";

export default async function HomePage() {
  const session = await getServerSession(authOptions);
  const { id: userId, role } = session!.user;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { department: true } });

  const where = visibilityWhere(userId, role, user.department);

  const [recentDocs, categories, favoriteCount] = await Promise.all([
    prisma.document.findMany({
      where: { ...where, archivedAt: null },
      include: { category: true, versions: { orderBy: { versionNumber: "desc" }, take: 1 } },
      orderBy: { updatedAt: "desc" },
      take: 8,
    }),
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

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400">Недавно опубликованные</h2>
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
              <DocumentCard
                key={doc.id}
                doc={{
                  ...doc,
                  currentStatus: doc.versions[0]?.status ?? null,
                }}
              />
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
