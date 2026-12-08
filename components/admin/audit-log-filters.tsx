"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

const FILTER_KEYS = ["action", "actorId", "from", "to"] as const;

const fieldClass =
  "rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

export function AuditLogFilters({
  actions,
  actors,
}: {
  actions: { value: string; label: string }[];
  actors: { id: string; fullName: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function updateParam(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    // Any filter change starts again from the first page.
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  }

  const hasFilters = FILTER_KEYS.some((key) => searchParams.get(key));

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div>
        <label htmlFor="audit-action" className="mb-1 block text-xs text-gray-500">
          Действие
        </label>
        <select
          id="audit-action"
          value={searchParams.get("action") ?? ""}
          onChange={(e) => updateParam("action", e.target.value)}
          className={fieldClass}
        >
          <option value="">Все действия</option>
          {actions.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="audit-actor" className="mb-1 block text-xs text-gray-500">
          Пользователь
        </label>
        <select
          id="audit-actor"
          value={searchParams.get("actorId") ?? ""}
          onChange={(e) => updateParam("actorId", e.target.value)}
          className={fieldClass}
        >
          <option value="">Все пользователи</option>
          {actors.map((a) => (
            <option key={a.id} value={a.id}>
              {a.fullName}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="audit-from" className="mb-1 block text-xs text-gray-500">
          С
        </label>
        <input
          id="audit-from"
          type="date"
          value={searchParams.get("from") ?? ""}
          onChange={(e) => updateParam("from", e.target.value)}
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor="audit-to" className="mb-1 block text-xs text-gray-500">
          По
        </label>
        <input
          id="audit-to"
          type="date"
          value={searchParams.get("to") ?? ""}
          onChange={(e) => updateParam("to", e.target.value)}
          className={fieldClass}
        />
      </div>
      {hasFilters && (
        <button
          type="button"
          onClick={() => router.push(pathname)}
          className="rounded-md px-3 py-2 text-sm text-gray-600 hover:bg-gray-100"
        >
          Сбросить
        </button>
      )}
    </div>
  );
}
