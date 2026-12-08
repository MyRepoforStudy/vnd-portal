import type { Role } from "@prisma/client";

// No server-only imports here: also used by client components.
export const ROLE_LABELS: Record<Role, string> = {
  NONE: "Нет доступа",
  VIEWER: "Просмотр",
  HR: "HR",
  ADMIN: "Администратор",
};
