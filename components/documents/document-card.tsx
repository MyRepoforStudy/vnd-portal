import Link from "next/link";
import { FileText, Lock } from "lucide-react";
import type { DocumentStatus } from "@prisma/client";
import { StatusBadge } from "@/components/documents/badges";

export interface DocumentCardData {
  id: string;
  title: string;
  documentNumber: string | null;
  isRestricted: boolean;
  category: { name: string };
  currentStatus: DocumentStatus | null;
  updatedAt: Date;
}

export function DocumentCard({ doc }: { doc: DocumentCardData }) {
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
        <div className="mt-2 flex items-center gap-2">
          {doc.currentStatus && <StatusBadge status={doc.currentStatus} />}
          <span className="text-xs text-gray-400">
            {new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" }).format(
              doc.updatedAt
            )}
          </span>
        </div>
      </div>
    </Link>
  );
}
