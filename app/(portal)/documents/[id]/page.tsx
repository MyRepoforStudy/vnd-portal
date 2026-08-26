import { notFound } from "next/navigation";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { visibilityWhere } from "@/lib/documents";
import { nextStatus } from "@/lib/document-state-machine";
import { logAudit } from "@/lib/audit";
import { StatusBadge } from "@/components/documents/badges";
import { FavoriteButton } from "@/components/documents/favorite-button";
import { VersionActions } from "@/components/documents/version-actions";
import { Download, Lock, Pencil, Plus } from "lucide-react";

const AVAILABLE_ACTIONS = ["submit", "publish", "reject", "discard", "archive"] as const;

export default async function DocumentDetailPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  const { id: userId, role } = session!.user;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { department: true } });
  const isHrPlus = role === "HR" || role === "ADMIN";

  const doc = await prisma.document.findFirst({
    where: { id: params.id, ...visibilityWhere(userId, role, user.department) },
    include: {
      category: true,
      createdBy: { select: { fullName: true } },
      versions: {
        orderBy: { versionNumber: "desc" },
        include: { author: { select: { fullName: true } }, publishedBy: { select: { fullName: true } } },
      },
    },
  });

  if (!doc) notFound();

  const favorite = await prisma.favorite.findUnique({
    where: { userId_documentId: { userId, documentId: doc.id } },
  });

  const publishedVersion = doc.versions.find((v) => v.status === "PUBLISHED");
  const visibleVersions = isHrPlus ? doc.versions : doc.versions.filter((v) => v.status === "PUBLISHED");

  if (!isHrPlus) {
    await logAudit(prisma, userId, "VIEW_DOCUMENT", { type: "Document", id: doc.id });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold text-gray-900">{doc.title}</h1>
            {doc.isRestricted && <Lock className="h-4 w-4 text-gray-400" aria-hidden="true" />}
          </div>
          <p className="mt-1 text-sm text-gray-500">
            {doc.documentNumber ? `№ ${doc.documentNumber} · ` : ""}
            {doc.category.name} · Автор: {doc.createdBy.fullName}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FavoriteButton documentId={doc.id} initial={!!favorite} />
          {publishedVersion && (
            <a
              href={`/api/documents/${doc.id}/download`}
              className="flex items-center gap-1.5 rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Скачать
            </a>
          )}
          {isHrPlus && (
            <>
              <Link
                href={`/documents/${doc.id}/edit`}
                className="flex items-center gap-1.5 rounded-md border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Редактировать
              </Link>
              <Link
                href={`/documents/${doc.id}/versions/new`}
                className="flex items-center gap-1.5 rounded-md border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Новая версия
              </Link>
            </>
          )}
        </div>
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">
          {isHrPlus ? "Версии" : "Текущая версия"}
        </h2>
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-400">
              <tr>
                <th className="px-4 py-2 font-medium">Версия</th>
                <th className="px-4 py-2 font-medium">Статус</th>
                <th className="px-4 py-2 font-medium">Автор</th>
                <th className="px-4 py-2 font-medium">Обновлено</th>
                {isHrPlus && <th className="px-4 py-2 font-medium">Действия</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visibleVersions.map((v) => {
                const actions = AVAILABLE_ACTIONS.filter((a) => nextStatus(v.status, a) !== null);
                return (
                  <tr key={v.id}>
                    <td className="px-4 py-3 font-medium text-gray-900">v{v.versionNumber}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={v.status} />
                    </td>
                    <td className="px-4 py-3 text-gray-600">{v.author.fullName}</td>
                    <td className="px-4 py-3 text-gray-500">
                      {new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" }).format(
                        v.updatedAt
                      )}
                    </td>
                    {isHrPlus && (
                      <td className="px-4 py-3">
                        <VersionActions documentId={doc.id} versionId={v.id} actions={actions} />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
