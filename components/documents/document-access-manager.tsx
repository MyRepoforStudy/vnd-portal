"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Building2, User, X } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";

export interface AccessGrant {
  id: string;
  granteeType: "USER" | "DEPARTMENT";
  department: string | null;
  user: { fullName: string; ldapUid: string } | null;
}

const inputClass =
  "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

export function DocumentAccessManager({
  documentId,
  isRestricted,
  grants,
  departments,
  users,
}: {
  documentId: string;
  isRestricted: boolean;
  grants: AccessGrant[];
  /** Departments seen in LDAP so far, as suggestions - free text is still accepted. */
  departments: string[];
  users: { ldapUid: string; fullName: string; department: string | null }[];
}) {
  const router = useRouter();
  const showToast = useToast();
  const [granteeType, setGranteeType] = useState<"DEPARTMENT" | "USER">("DEPARTMENT");
  const [value, setValue] = useState("");
  const [isPending, startTransition] = useTransition();

  function add(event: FormEvent) {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    startTransition(async () => {
      const res = await fetch(`/api/documents/${documentId}/access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          granteeType === "DEPARTMENT" ? { granteeType, department: trimmed } : { granteeType, ldapUid: trimmed }
        ),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        showToast(body.error ?? "Не удалось выдать доступ");
        return;
      }
      setValue("");
      showToast("Доступ выдан", "success");
      router.refresh();
    });
  }

  function remove(grant: AccessGrant) {
    startTransition(async () => {
      const res = await fetch(`/api/documents/${documentId}/access/${grant.id}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        showToast(body.error ?? "Не удалось отозвать доступ");
        return;
      }
      showToast("Доступ отозван", "success");
      router.refresh();
    });
  }

  return (
    <section id="access" className="space-y-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <div>
        <h2 className="text-base font-semibold text-gray-900">Доступ к документу</h2>
        {!isRestricted ? (
          <p className="mt-1 text-sm text-gray-500">
            Сейчас документ виден всем сотрудникам с ролью «Просмотр». Список ниже начнёт действовать, когда
            включите «Ограниченный доступ» и сохраните.
          </p>
        ) : grants.length === 0 ? (
          <p className="mt-1 text-sm text-amber-700">
            Доступ ограничен, но разрешений нет — документ видят только HR и администраторы.
          </p>
        ) : (
          <p className="mt-1 text-sm text-gray-500">
            Документ видят только HR, администраторы и перечисленные ниже.
          </p>
        )}
      </div>

      {grants.length > 0 && (
        <ul className="divide-y divide-gray-100 rounded-md border border-gray-200">
          {grants.map((grant) => (
            <li key={grant.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="flex min-w-0 items-center gap-2 text-gray-800">
                {grant.granteeType === "DEPARTMENT" ? (
                  <>
                    <Building2 className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                    <span className="truncate">Отдел «{grant.department}»</span>
                  </>
                ) : (
                  <>
                    <User className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                    <span className="truncate">
                      {grant.user?.fullName ?? "удалённый пользователь"}
                      {grant.user && <span className="text-gray-400"> ({grant.user.ldapUid})</span>}
                    </span>
                  </>
                )}
              </span>
              <button
                type="button"
                disabled={isPending}
                onClick={() => remove(grant)}
                aria-label="Отозвать доступ"
                className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-red-600 disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor="granteeType" className="mb-1 block text-xs text-gray-500">
            Кому
          </label>
          <select
            id="granteeType"
            value={granteeType}
            onChange={(e) => {
              setGranteeType(e.target.value as "DEPARTMENT" | "USER");
              setValue("");
            }}
            className={inputClass}
          >
            <option value="DEPARTMENT">Отделу</option>
            <option value="USER">Сотруднику</option>
          </select>
        </div>
        <div className="min-w-[16rem] flex-1">
          <label htmlFor="grantee" className="mb-1 block text-xs text-gray-500">
            {granteeType === "DEPARTMENT" ? "Название отдела (как в AD)" : "Логин сотрудника"}
          </label>
          <input
            id="grantee"
            list={granteeType === "DEPARTMENT" ? "access-departments" : "access-users"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={granteeType === "DEPARTMENT" ? "Например: Комплаенс" : "Начните вводить имя или логин"}
            className={inputClass}
          />
          <datalist id="access-departments">
            {departments.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
          <datalist id="access-users">
            {users.map((u) => (
              <option key={u.ldapUid} value={u.ldapUid}>
                {u.fullName}
                {u.department ? ` · ${u.department}` : ""}
              </option>
            ))}
          </datalist>
        </div>
        <button
          type="submit"
          disabled={isPending || !value.trim()}
          className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-700 disabled:opacity-50"
        >
          Выдать доступ
        </button>
      </form>
      {granteeType === "USER" && (
        <p className="text-xs text-gray-500">
          В списке только сотрудники, которые хотя бы раз входили в систему. Для остальных выдайте доступ их отделу.
        </p>
      )}
    </section>
  );
}
