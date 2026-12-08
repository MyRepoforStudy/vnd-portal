import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isHrPlus, listInclude, parseView, VIEW_COOKIE, visibilityWhere } from "@/lib/documents";
import { DocumentList } from "@/components/documents/document-list";

export default async function FavoritesPage({ searchParams }: { searchParams: { view?: string } }) {
  const session = await getServerSession(authOptions);
  const { id: userId, role } = session!.user;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { department: true } });

  const favorites = await prisma.favorite.findMany({
    where: {
      userId,
      document: { AND: [visibilityWhere(userId, role, user.department), { archivedAt: null }] },
    },
    include: { document: { include: listInclude(role) } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-5">
      <h1 className="text-lg font-semibold text-gray-900">Избранное</h1>
      <DocumentList
        docs={favorites.map((f) => f.document)}
        view={parseView(searchParams.view, cookies().get(VIEW_COOKIE)?.value)}
        forHr={isHrPlus(role)}
        emptyText="Вы ещё не добавили документы в избранное — это делается кнопкой «В избранное» на странице документа."
      />
    </div>
  );
}
