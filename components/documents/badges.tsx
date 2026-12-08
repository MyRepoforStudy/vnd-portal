import type { DocumentStatus, Role } from "@prisma/client";
import { ROLE_LABELS } from "@/lib/roles";
import { formatDate } from "@/lib/format";
import type { ReviewState } from "@/lib/documents";

const STATUS_LABELS: Record<DocumentStatus, string> = {
  DRAFT: "Черновик",
  ON_REVIEW: "На согласовании",
  PUBLISHED: "Опубликован",
  ARCHIVED: "Архив",
};

const STATUS_STYLES: Record<DocumentStatus, string> = {
  DRAFT: "bg-gray-100 text-gray-600",
  ON_REVIEW: "bg-amber-100 text-amber-700",
  PUBLISHED: "bg-green-100 text-green-700",
  ARCHIVED: "bg-gray-100 text-gray-400",
};

export function StatusBadge({ status }: { status: DocumentStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

const ROLE_STYLES: Record<Role, string> = {
  NONE: "bg-gray-100 text-gray-400",
  VIEWER: "bg-blue-100 text-blue-700",
  HR: "bg-purple-100 text-purple-700",
  ADMIN: "bg-brand-100 text-brand-700",
};

export function RoleBadge({ role }: { role: Role }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${ROLE_STYLES[role]}`}>
      {ROLE_LABELS[role]}
    </span>
  );
}

/** Review deadline badge for HR/Admin - nothing for documents comfortably within their deadline. */
export function ReviewBadge({ state, dueAt }: { state: ReviewState | null; dueAt: Date | null }) {
  if (!dueAt || (state !== "overdue" && state !== "soon")) return null;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
        state === "overdue" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
      }`}
    >
      {state === "overdue" ? "Пересмотр просрочен" : "Пересмотр до"} {formatDate(dueAt)}
    </span>
  );
}

/** Shown only while an edition isn't in force yet - once it is, the date is just a detail on the card. */
export function EffectiveBadge({ effectiveFrom }: { effectiveFrom: Date | null }) {
  if (!effectiveFrom || effectiveFrom.getTime() <= Date.now()) return null;
  return (
    <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-700">
      Вступает в силу {formatDate(effectiveFrom)}
    </span>
  );
}
