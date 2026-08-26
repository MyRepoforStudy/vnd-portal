"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Role } from "@prisma/client";
import { useToast } from "@/components/ui/toast-provider";

const ROLES: Role[] = ["NONE", "VIEWER", "HR", "ADMIN"];
const LABELS: Record<Role, string> = { NONE: "Нет доступа", VIEWER: "Просмотр", HR: "HR", ADMIN: "Администратор" };

export function RoleSelect({ userId, role, disabled }: { userId: string; role: Role; disabled?: boolean }) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const showToast = useToast();

  function handleChange(next: Role) {
    if (next === role) return;
    startTransition(async () => {
      const res = await fetch(`/api/admin/users/${userId}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: next }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        showToast(body.error ?? "Не удалось изменить роль");
        return;
      }
      showToast(`Роль изменена на «${LABELS[next]}»`, "success");
      router.refresh();
    });
  }

  return (
    <select
      value={role}
      disabled={disabled || isPending}
      onChange={(e) => handleChange(e.target.value as Role)}
      className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900 disabled:opacity-50"
    >
      {ROLES.map((r) => (
        <option key={r} value={r}>
          {LABELS[r]}
        </option>
      ))}
    </select>
  );
}
