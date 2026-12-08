import Link from "next/link";
import { Download, Lock } from "lucide-react";
import { categoryLabel, DocumentCard, type DocumentListItem } from "@/components/documents/document-card";
import { StatusBadge } from "@/components/documents/badges";
import { downloadUrl, type ListView } from "@/lib/documents";
import { fileTypeLabel } from "@/lib/file-types";
import { formatTimestampDate } from "@/lib/format";

/** The document list used on the category page, "all documents" and search results - as a table or as cards. */
export function DocumentList({
  docs,
  view,
  forHr,
  emptyText = "Документы не найдены.",
}: {
  docs: DocumentListItem[];
  view: ListView;
  forHr: boolean;
  emptyText?: string;
}) {
  if (docs.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-gray-200 p-6 text-center text-sm text-gray-400">{emptyText}</p>
    );
  }

  if (view === "cards") {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {docs.map((doc) => (
          <DocumentCard key={doc.id} doc={doc} forHr={forHr} />
        ))}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
      <table className="w-full text-sm">
        <thead className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-400">
          <tr>
            <th className="px-4 py-2 font-medium">Название</th>
            <th className="px-4 py-2 font-medium">Категория</th>
            <th className="px-4 py-2 font-medium">Тип</th>
            <th className="whitespace-nowrap px-4 py-2 font-medium">Дата публикации</th>
            <th className="px-4 py-2 font-medium">Подразделение</th>
            <th className="px-4 py-2" aria-label="Скачать" />
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {docs.map((doc) => {
            const version = doc.versions[0];
            return (
              <tr key={doc.id} className="hover:bg-gray-50">
                <td className="max-w-md px-4 py-3">
                  <Link href={`/documents/${doc.id}`} className="group block">
                    <span className="flex items-center gap-1.5 font-medium text-gray-900 group-hover:text-brand-600">
                      <span className="truncate">{doc.title}</span>
                      {doc.isRestricted && <Lock className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden="true" />}
                    </span>
                    {(doc.documentNumber || (forHr && version && version.status !== "PUBLISHED")) && (
                      <span className="mt-0.5 flex items-center gap-2 text-xs text-gray-500">
                        {doc.documentNumber && `№ ${doc.documentNumber}`}
                        {forHr && version && version.status !== "PUBLISHED" && <StatusBadge status={version.status} />}
                      </span>
                    )}
                  </Link>
                </td>
                <td className="px-4 py-3 text-gray-600">{categoryLabel(doc.category)}</td>
                <td className="px-4 py-3 text-gray-600">{version ? fileTypeLabel(version.mimeType) : "—"}</td>
                <td className="whitespace-nowrap px-4 py-3 text-gray-600">
                  {doc.publishedAt ? formatTimestampDate(doc.publishedAt) : "—"}
                </td>
                <td className="px-4 py-3 text-gray-600">{doc.ownerDepartment ?? "—"}</td>
                <td className="px-4 py-3 text-right">
                  {version && (
                    <a
                      href={downloadUrl(doc.id, { versionId: forHr ? version.id : undefined })}
                      className="inline-flex rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-brand-600"
                      title="Скачать"
                      aria-label={`Скачать «${doc.title}»`}
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                    </a>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
