import { notFound } from "next/navigation";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { Download, FileText, Lock, Pencil, Plus } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { downloadUrl, isHrPlus, pickDisplayVersion, reviewState, visibilityWhere } from "@/lib/documents";
import { nextStatus } from "@/lib/document-state-machine";
import { logAudit } from "@/lib/audit";
import { recordDocumentView } from "@/lib/views";
import { categoryPath, getAllCategories } from "@/lib/categories";
import { fileTypeLabel, isPreviewable } from "@/lib/file-types";
import { formatDate, formatDateTime, formatFileSize, formatTimestampDate } from "@/lib/format";
import { EffectiveBadge, ReviewBadge, StatusBadge } from "@/components/documents/badges";
import { FavoriteButton } from "@/components/documents/favorite-button";
import { VersionActions } from "@/components/documents/version-actions";
import { DeleteDocumentButton, RestoreDocumentButton } from "@/components/documents/document-delete-actions";

const AVAILABLE_ACTIONS = ["submit", "publish", "reject", "discard", "archive"] as const;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-gray-400">{label}</dt>
      <dd className="mt-0.5 text-sm text-gray-900">{children}</dd>
    </div>
  );
}

export default async function DocumentDetailPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  const { id: userId, role } = session!.user;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { department: true } });
  const hr = isHrPlus(role);

  const doc = await prisma.document.findFirst({
    where: { AND: [{ id: params.id }, visibilityWhere(userId, role, user.department)] },
    include: {
      versions: {
        // Readers only ever get the published edition - not even fetched otherwise.
        where: hr ? undefined : { status: "PUBLISHED" },
        orderBy: { versionNumber: "desc" },
        include: { author: { select: { fullName: true } } },
      },
    },
  });

  if (!doc) notFound();

  const [favorite, grants, categories] = await Promise.all([
    prisma.favorite.findUnique({ where: { userId_documentId: { userId, documentId: doc.id } } }),
    hr && doc.isRestricted
      ? prisma.documentAccess.findMany({
          where: { documentId: doc.id },
          include: { user: { select: { fullName: true } } },
          orderBy: { createdAt: "asc" },
        })
      : Promise.resolve([]),
    getAllCategories(),
    recordDocumentView(userId, doc.id),
    hr ? Promise.resolve() : logAudit(prisma, userId, "VIEW_DOCUMENT", { type: "Document", id: doc.id }),
  ]);

  const path = categoryPath(categories, doc.categoryId);
  const publishedVersion = doc.versions.find((v) => v.status === "PUBLISHED");
  // What the page shows: the published edition, or for HR/Admin the newest
  // draft of a document that hasn't been published yet.
  const shown = pickDisplayVersion(doc.versions);
  const shownFile = shown ? downloadUrl(doc.id, { versionId: hr ? shown.id : undefined }) : null;
  const keywords = doc.keywords?.split(",").map((k) => k.trim()).filter(Boolean) ?? [];

  return (
    <div className="space-y-5">
      <nav aria-label="Путь" className="flex flex-wrap items-center gap-1 text-sm text-gray-500">
        <Link href="/documents" className="hover:text-brand-600">
          Все документы
        </Link>
        {path.map((c) => (
          <span key={c.id} className="flex items-center gap-1">
            <span aria-hidden="true">›</span>
            <Link href={`/documents?category=${c.slug}`} className="hover:text-brand-600">
              {c.name}
            </Link>
          </span>
        ))}
      </nav>

      {doc.archivedAt && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>Документ удалён {formatDateTime(doc.archivedAt)} — сотрудники его не видят.</span>
          <RestoreDocumentButton documentId={doc.id} />
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-gray-900">{doc.title}</h1>
            {doc.isRestricted && <Lock className="h-4 w-4 shrink-0 text-gray-400" aria-label="Ограниченный доступ" />}
          </div>
          {doc.documentNumber && <p className="mt-1 text-sm text-gray-500">№ {doc.documentNumber}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {hr && shown && shown.status !== "PUBLISHED" && <StatusBadge status={shown.status} />}
            <EffectiveBadge effectiveFrom={shown?.effectiveFrom ?? null} />
            {hr && <ReviewBadge state={reviewState(doc.reviewDueAt)} dueAt={doc.reviewDueAt} />}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FavoriteButton documentId={doc.id} initial={!!favorite} />
          {shownFile && (
            <a
              href={shownFile}
              className="flex items-center gap-1.5 rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Скачать оригинал
            </a>
          )}
          {hr && !doc.archivedAt && (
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
                Новая редакция
              </Link>
              <DeleteDocumentButton documentId={doc.id} title={doc.title} />
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {shown && isPreviewable(shown.mimeType) ? (
            // Shown inside the portal (same-origin, through the ACL-checked
            // download route), so nobody has to save the file to read it.
            <iframe
              src={downloadUrl(doc.id, { versionId: hr ? shown.id : undefined, inline: true })}
              title={`Просмотр: ${doc.title}`}
              className="h-[75vh] min-h-[480px] w-full rounded-lg border border-gray-200 bg-gray-50"
            />
          ) : (
            <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-gray-300 bg-white p-6 text-center">
              <FileText className="h-10 w-10 text-gray-300" aria-hidden="true" />
              <p className="text-sm text-gray-500">
                {shown
                  ? `Предпросмотр в портале доступен для PDF. Это файл ${fileTypeLabel(shown.mimeType)} — скачайте его, чтобы открыть.`
                  : "У документа ещё нет файла."}
              </p>
              {shownFile && (
                <a href={shownFile} className="text-sm font-medium text-brand-600 hover:underline">
                  Скачать {shown?.fileName}
                </a>
              )}
            </div>
          )}
        </div>

        <aside className="space-y-4">
          <section className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-gray-900">О документе</h2>
            <dl className="space-y-3">
              {doc.documentNumber && <Field label="Номер">{doc.documentNumber}</Field>}
              <Field label="Категория">{path.map((c) => c.name).join(" › ") || "—"}</Field>
              <Field label="Дата публикации">
                {publishedVersion?.publishedAt ? formatTimestampDate(publishedVersion.publishedAt) : "Ещё не опубликован"}
              </Field>
              <Field label="Ответственное подразделение">{doc.ownerDepartment ?? "—"}</Field>
              {shown && (
                <Field label="Формат и размер">
                  {fileTypeLabel(shown.mimeType)}, {formatFileSize(shown.fileSize)}
                </Field>
              )}
              {shown?.effectiveFrom && <Field label="Вступает в силу">{formatDate(shown.effectiveFrom)}</Field>}
              {shown && <Field label="Редакция">v{shown.versionNumber}</Field>}
              {hr && <Field label="Срок пересмотра">{doc.reviewDueAt ? formatDate(doc.reviewDueAt) : "Не задан"}</Field>}
            </dl>
            {doc.description && (
              <div className="mt-4 border-t border-gray-100 pt-3">
                <h3 className="text-xs uppercase tracking-wide text-gray-400">Краткое описание</h3>
                <p className="mt-1 whitespace-pre-line text-sm text-gray-700">{doc.description}</p>
              </div>
            )}
            {keywords.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-gray-100 pt-3">
                {keywords.map((k) => (
                  <Link
                    key={k}
                    href={`/search?q=${encodeURIComponent(k)}`}
                    className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600 hover:bg-brand-50 hover:text-brand-700"
                  >
                    {k}
                  </Link>
                ))}
              </div>
            )}
          </section>

          {hr && doc.isRestricted && (
            <section className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-gray-900">Доступ</h2>
                <Link href={`/documents/${doc.id}/edit#access`} className="text-xs text-brand-600 hover:underline">
                  Настроить
                </Link>
              </div>
              {grants.length === 0 ? (
                <p className="text-sm text-amber-700">
                  Доступ ограничен, но разрешений нет — документ видят только HR и администраторы.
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
        </aside>
      </div>

      {/* Edition history is an authoring tool; readers just get the current edition above. */}
      {hr && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">Редакции</h2>
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
            <table className="w-full text-sm">
              <thead className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-400">
                <tr>
                  <th className="px-4 py-2 font-medium">Редакция</th>
                  <th className="px-4 py-2 font-medium">Статус</th>
                  <th className="px-4 py-2 font-medium">Что изменилось</th>
                  <th className="px-4 py-2 font-medium">Вступает в силу</th>
                  <th className="px-4 py-2 font-medium">Автор</th>
                  <th className="px-4 py-2 font-medium">Обновлено</th>
                  <th className="px-4 py-2 font-medium">Файл</th>
                  <th className="px-4 py-2 font-medium">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {doc.versions.map((v) => {
                  const actions = AVAILABLE_ACTIONS.filter((a) => nextStatus(v.status, a) !== null);
                  return (
                    <tr key={v.id}>
                      <td className="px-4 py-3 font-medium text-gray-900">v{v.versionNumber}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={v.status} />
                      </td>
                      <td className="max-w-xs px-4 py-3 text-gray-600">{v.summary ?? "—"}</td>
                      <td className="px-4 py-3 text-gray-600">{v.effectiveFrom ? formatDate(v.effectiveFrom) : "—"}</td>
                      <td className="px-4 py-3 text-gray-600">{v.author.fullName}</td>
                      <td className="px-4 py-3 text-gray-500">{formatTimestampDate(v.updatedAt)}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {isPreviewable(v.mimeType) && (
                          <a
                            href={downloadUrl(doc.id, { versionId: v.id, inline: true })}
                            target="_blank"
                            rel="noopener"
                            className="mr-3 text-brand-600 hover:underline"
                          >
                            Открыть
                          </a>
                        )}
                        <a href={downloadUrl(doc.id, { versionId: v.id })} className="text-brand-600 hover:underline">
                          Скачать
                        </a>
                      </td>
                      <td className="px-4 py-3">
                        {!doc.archivedAt && <VersionActions documentId={doc.id} versionId={v.id} actions={actions} />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
