import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { visibilityWhere } from "@/lib/documents";
import { DocumentCard } from "@/components/documents/document-card";

export default async function FavoritesPage() {
  const session = await getServerSession(authOptions);
  const { id: userId, role } = session!.user;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { department: true } });

  const favorites = await prisma.favorite.findMany({
    where: {
      userId,
      document: { ...visibilityWhere(userId, role, user.department), archivedAt: null },
    },
    include: {
      document: {
        include: { category: true, versions: { orderBy: { versionNumber: "desc" }, take: 1 } },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-lg font-semibold text-gray-900">Избранное</h1>
      {favorites.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-200 p-6 text-center text-sm text-gray-400">
          Вы ещё не добавили документы в избранное.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {favorites.map((f) => (
            <DocumentCard
              key={f.id}
              doc={{ ...f.document, currentStatus: f.document.versions[0]?.status ?? null }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
