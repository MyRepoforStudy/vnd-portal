import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isHrPlus, listInclude, parseView, VIEW_COOKIE, visibilityWhere } from "@/lib/documents";
import { DocumentList } from "@/components/documents/document-list";

export default async function RecentPage({ searchParams }: { searchParams: { view?: string } }) {
  const session = await getServerSession(authOptions);
  const { id: userId, role } = session!.user;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { department: true } });

  // Only documents still visible to the user: one that was since deleted or
  // had its access withdrawn drops out of their history.
  const views = await prisma.documentView.findMany({
    where: {
      userId,
      document: { AND: [visibilityWhere(userId, role, user.department), { archivedAt: null }] },
    },
    include: { document: { include: listInclude(role) } },
    orderBy: { lastViewedAt: "desc" },
    take: 50,
  });

  return (
    <div className="space-y-5">
      <h1 className="text-lg font-semibold text-gray-900">Недавно открытые</h1>
      <DocumentList
        docs={views.map((v) => v.document)}
        view={parseView(searchParams.view, cookies().get(VIEW_COOKIE)?.value)}
        forHr={isHrPlus(role)}
        emptyText="Вы ещё не открывали документы."
      />
    </div>
  );
}
