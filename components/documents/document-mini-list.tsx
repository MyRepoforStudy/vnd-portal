import Link from "next/link";
import { FileText } from "lucide-react";
import { categoryLabel, type DocumentListItem } from "@/components/documents/document-card";
import { fileTypeLabel } from "@/lib/file-types";

/** Compact document list for the home page panels. */
export function DocumentMiniList({
  title,
  docs,
  moreHref,
  emptyText,
  meta,
}: {
  title: string;
  docs: DocumentListItem[];
  moreHref?: string;
  emptyText: string;
  /** Extra text shown under a row, e.g. the publication date or number of readers. */
  meta?: (doc: DocumentListItem) => string | null;
}) {
  return (
    <section className="rounded-lg border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
        <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
        {moreHref && docs.length > 0 && (
          <Link href={moreHref} className="text-xs text-brand-600 hover:underline">
            Все →
          </Link>
        )}
      </div>
      {docs.length === 0 ? (
        <p className="px-4 py-5 text-center text-sm text-gray-400">{emptyText}</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {docs.map((doc) => {
            const version = doc.versions[0];
            const extra = meta?.(doc);
            return (
              <li key={doc.id}>
                <Link href={`/documents/${doc.id}`} className="flex items-start gap-3 px-4 py-2.5 hover:bg-gray-50">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-gray-900">{doc.title}</span>
                    <span className="block truncate text-xs text-gray-500">
                      {doc.documentNumber ? `№ ${doc.documentNumber} · ` : ""}
                      {categoryLabel(doc.category)}
                      {version ? ` · ${fileTypeLabel(version.mimeType)}` : ""}
                    </span>
                    {extra && <span className="block text-xs text-gray-400">{extra}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
