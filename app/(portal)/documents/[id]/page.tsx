import { notFound } from "next/navigation";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isHrPlus, pickDisplayVersion, reviewState, visibilityWhere } from "@/lib/documents";
import { nextStatus } from "@/lib/document-state-machine";
import { logAudit } from "@/lib/audit";
import { formatDate, formatTimestampDate } from "@/lib/format";
import { EffectiveBadge, ReviewBadge, StatusBadge } from "@/components/documents/badges";
import { FavoriteButton } from "@/components/documents/favorite-button";
import { VersionActions } from "@/components/documents/version-actions";
import { Download, ExternalLink, Lock, Pencil, Plus } from "lucide-react";

const AVAILABLE_ACTIONS = ["submit", "publish", "reject", "discard", "archive"] as const;

const isPdf = (mimeType: string) => mimeType === "application/pdf";

export default async function DocumentDetailPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  const { id: userId, role } = session!.user;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { department: true } });
  const hr = isHrPlus(role);

  const doc = await prisma.document.findFirst({
    where: { id: params.id, ...visibilityWhere(userId, role, user.department) },
    include: {
      category: true,
      createdBy: { select: { fullName: true } },
      versions: {
        // Readers only ever get the published edition - not even fetched otherwise.
        where: hr ? undefined : { status: "PUBLISHED" },
        orderBy: { versionNumber: "desc" },
        include: { author: { select: { fullName: true } } },
      },
    },
  });

  if (!doc) notFound();

  const [favorite, grants] = await Promise.all([
    prisma.favorite.findUnique({ where: { userId_documentId: { userId, documentId: doc.id } } }),
    hr && doc.isRestricted
      ? prisma.documentAccess.findMany({
          where: { documentId: doc.id },
          include: { user: { select: { fullName: true } } },
          orderBy: { createdAt: "asc" },
        })
      : Promise.resolve([]),
  ]);

  const publishedVersion = doc.versions.find((v) => v.status === "PUBLISHED");
  const currentVersion = pickDisplayVersion(doc.versions);
  const downloadUrl = (versionId?: string, inline = false) => {
    const qs = new URLSearchParams();
    if (versionId) qs.set("versionId", versionId);
    if (inline) qs.set("inline", "1");
    const query = qs.toString();
    return `/api/documents/${doc.id}/download${query ? `?${query}` : ""}`;
  };

  if (!hr) {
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
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <EffectiveBadge effectiveFrom={currentVersion?.effectiveFrom ?? null} />
            {hr && <ReviewBadge state={reviewState(doc.reviewDueAt)} dueAt={doc.reviewDueAt} />}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FavoriteButton documentId={doc.id} initial={!!favorite} />
          {publishedVersion && isPdf(publishedVersion.mimeType) && (
            <a
              href={downloadUrl(undefined, true)}
              target="_blank"
              rel="noopener"
              className="flex items-center gap-1.5 rounded-md border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Открыть
            </a>
          )}
          {publishedVersion && (
            <a
              href={downloadUrl()}
              className="flex items-center gap-1.5 rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Скачать
            </a>
          )}
          {hr && (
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

      <dl className="grid grid-cols-1 gap-4 rounded-lg border border-gray-200 bg-white p-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs uppercase tracking-wide text-gray-400">Вступает в силу</dt>
          <dd className="mt-1 text-gray-900">
            {currentVersion?.effectiveFrom ? formatDate(currentVersion.effectiveFrom) : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-gray-400">Опубликован</dt>
          <dd className="mt-1 text-gray-900">
            {publishedVersion?.publishedAt ? formatTimestampDate(publishedVersion.publishedAt) : "Ещё не опубликован"}
          </dd>
        </div>
        {hr && (
          <div>
            <dt className="text-xs uppercase tracking-wide text-gray-400">Срок пересмотра</dt>
            <dd className="mt-1 text-gray-900">{doc.reviewDueAt ? formatDate(doc.reviewDueAt) : "Не задан"}</dd>
          </div>
        )}
        {currentVersion?.summary && (
          <div className="sm:col-span-3">
            <dt className="text-xs uppercase tracking-wide text-gray-400">Описание редакции</dt>
            <dd className="mt-1 whitespace-pre-line text-gray-700">{currentVersion.summary}</dd>
          </div>
        )}
      </dl>

      {hr && doc.isRestricted && (
        <section className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400">Доступ</h2>
            <Link href={`/documents/${doc.id}/edit#access`} className="text-sm text-brand-600 hover:underline">
              Настроить
            </Link>
          </div>
          {grants.length === 0 ? (
            <p className="text-sm text-amber-700">
              Ограниченный доступ, но разрешений не выдано — документ видят только HR и администраторы.
            </p>
          ) : (
            <p className="text-sm text-gray-700">
              {grants
                .map((g) =>
                  g.granteeType === "DEPARTMENT" ? `Отдел «${g.department}»` : g.user?.fullName ?? "удалённый пользователь"
                )
                .join(", ")}
            </p>
          )}
        </section>
      )}

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">
          {hr ? "Версии" : "Текущая версия"}
        </h2>
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-400">
              <tr>
                <th className="px-4 py-2 font-medium">Версия</th>
                <th className="px-4 py-2 font-medium">Статус</th>
                <th className="px-4 py-2 font-medium">Вступает в силу</th>
                <th className="px-4 py-2 font-medium">Автор</th>
                <th className="px-4 py-2 font-medium">Обновлено</th>
                <th className="px-4 py-2 font-medium">Файл</th>
                {hr && <th className="px-4 py-2 font-medium">Действия</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {doc.versions.map((v) => {
                const actions = AVAILABLE_ACTIONS.filter((a) => nextStatus(v.status, a) !== null);
                // Readers can't pass versionId (the route ignores it for them); HR/Admin
                // open the exact version, which is how an edition gets reviewed before publishing.
                const versionParam = hr ? v.id : undefined;
                return (
                  <tr key={v.id}>
                    <td className="px-4 py-3 font-medium text-gray-900">v{v.versionNumber}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={v.status} />
                    </td>
                    <td className="px-4 py-3 text-gray-600">{v.effectiveFrom ? formatDate(v.effectiveFrom) : "—"}</td>
                    <td className="px-4 py-3 text-gray-600">{v.author.fullName}</td>
                    <td className="px-4 py-3 text-gray-500">{formatTimestampDate(v.updatedAt)}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {isPdf(v.mimeType) && (
                        <a
                          href={downloadUrl(versionParam, true)}
                          target="_blank"
                          rel="noopener"
                          className="mr-3 text-brand-600 hover:underline"
                        >
                          Открыть
                        </a>
                      )}
                      <a href={downloadUrl(versionParam)} className="text-brand-600 hover:underline">
                        Скачать
                      </a>
                    </td>
                    {hr && (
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
