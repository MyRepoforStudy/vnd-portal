import Link from "next/link";
import { FileText, Lock } from "lucide-react";
import type { DocumentStatus } from "@prisma/client";
import { EffectiveBadge, ReviewBadge, StatusBadge } from "@/components/documents/badges";
import { reviewState } from "@/lib/documents";
import { formatTimestampDate } from "@/lib/format";

/**
 * Structurally matches a Document queried with
 * `include: { category: true, versions: listVersionsArg(role) }` - the
 * single included version is the newest one for HR/Admin and the published
 * one for everyone else.
 */
export interface DocumentCardData {
  id: string;
  title: string;
  documentNumber: string | null;
  isRestricted: boolean;
  reviewDueAt: Date | null;
  updatedAt: Date;
  category: { name: string };
  versions: { status: DocumentStatus; effectiveFrom: Date | null }[];
}

export function DocumentCard({ doc, forHr }: { doc: DocumentCardData; forHr: boolean }) {
  const version = doc.versions[0];
  return (
    <Link
      href={`/documents/${doc.id}`}
      className="flex items-start gap-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm transition hover:border-brand-300 hover:shadow"
    >
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-gray-50 text-gray-400">
        <FileText className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="truncate text-sm font-medium text-gray-900">{doc.title}</h3>
          {doc.isRestricted && <Lock className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden="true" />}
        </div>
        <p className="mt-0.5 truncate text-xs text-gray-500">
          {doc.documentNumber ? `№ ${doc.documentNumber} · ` : ""}
          {doc.category.name}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {/* Everything a VIEWER can see is published, so status is HR/Admin-only noise-reduction. */}
          {forHr && version && <StatusBadge status={version.status} />}
          <EffectiveBadge effectiveFrom={version?.effectiveFrom ?? null} />
          {forHr && <ReviewBadge state={reviewState(doc.reviewDueAt)} dueAt={doc.reviewDueAt} />}
          <span className="text-xs text-gray-400">Обновлён {formatTimestampDate(doc.updatedAt)}</span>
        </div>
      </div>
    </Link>
  );
}
