import type { DocumentStatus, Role } from "@prisma/client";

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

export const ROLE_LABELS: Record<Role, string> = {
  NONE: "Нет доступа",
  VIEWER: "Просмотр",
  HR: "HR",
  ADMIN: "Администратор",
};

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
