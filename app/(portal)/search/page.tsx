import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { searchDocuments } from "@/lib/search";
import { StatusBadge } from "@/components/documents/badges";
import Link from "next/link";
import { FileText, Lock } from "lucide-react";

export default async function SearchPage({ searchParams }: { searchParams: { q?: string } }) {
  const session = await getServerSession(authOptions);
  const { id: userId, role } = session!.user;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { department: true } });

  const query = searchParams.q ?? "";
  const hits = query ? await searchDocuments(query, { userId, role, department: user.department }) : [];
  const categories = hits.length
    ? await prisma.category.findMany({ where: { id: { in: hits.map((h) => h.categoryId) } } })
    : [];
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  return (
    <div className="space-y-6">
      <h1 className="text-lg font-semibold text-gray-900">Поиск{query ? `: «${query}»` : ""}</h1>

      {!query ? (
        <p className="text-sm text-gray-500">Введите запрос в поле поиска сверху.</p>
      ) : hits.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-200 p-6 text-center text-sm text-gray-400">
          Ничего не найдено.
        </p>
      ) : (
        <div className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
          {hits.map((hit) => (
            <Link
              key={hit.id}
              href={`/documents/${hit.id}`}
              className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50"
            >
              <FileText className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-gray-900">{hit.title}</span>
                  {hit.isRestricted && <Lock className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden="true" />}
                </div>
                <p className="truncate text-xs text-gray-500">
                  {hit.documentNumber ? `№ ${hit.documentNumber} · ` : ""}
                  {categoryById.get(hit.categoryId)?.name}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
