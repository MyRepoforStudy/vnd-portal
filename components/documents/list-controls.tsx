"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LayoutGrid, List } from "lucide-react";
import { FILE_TYPES } from "@/lib/file-types";
import { VIEW_COOKIE } from "@/lib/documents";

const selectClass =
  "rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

/** Sort, filters and table/cards toggle for a document list - all state lives in the URL. */
export function ListControls({
  view,
  departments,
  forHr,
  relevanceSort = false,
}: {
  view: "table" | "cards";
  departments: string[];
  forHr: boolean;
  /** Search results: offer (and default to) "by relevance". */
  relevanceSort?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function update(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    router.push(`${pathname}?${params.toString()}`);
  }

  function setView(next: "table" | "cards") {
    document.cookie = `${VIEW_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    update("view", next);
  }

  const sort = searchParams.get("sort") ?? (relevanceSort ? "relevance" : "date");

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="list-sort">
          Сортировка
        </label>
        <select id="list-sort" value={sort} onChange={(e) => update("sort", e.target.value)} className={selectClass}>
          {relevanceSort && <option value="relevance">По релевантности</option>}
          <option value="date">Сначала новые</option>
          <option value="title">По названию</option>
          <option value="department">По подразделению</option>
        </select>

        <label className="sr-only" htmlFor="list-type">
          Тип файла
        </label>
        <select
          id="list-type"
          value={searchParams.get("type") ?? ""}
          onChange={(e) => update("type", e.target.value)}
          className={selectClass}
        >
          <option value="">Все типы файлов</option>
          {Object.entries(FILE_TYPES).map(([key, type]) => (
            <option key={key} value={key}>
              {type.label}
            </option>
          ))}
        </select>

        {departments.length > 0 && (
          <>
            <label className="sr-only" htmlFor="list-dept">
              Подразделение
            </label>
            <select
              id="list-dept"
              value={searchParams.get("dept") ?? ""}
              onChange={(e) => update("dept", e.target.value)}
              className={`${selectClass} max-w-[16rem]`}
            >
              <option value="">Все подразделения</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </>
        )}

        {forHr && (
          <>
            <label className="sr-only" htmlFor="list-status">
              Статус
            </label>
            <select
              id="list-status"
              value={searchParams.get("status") ?? ""}
              onChange={(e) => update("status", e.target.value)}
              className={selectClass}
            >
              <option value="">Любой статус</option>
              <option value="published">Опубликованные</option>
              <option value="work">Черновики и на согласовании</option>
            </select>
          </>
        )}
      </div>

      <div className="flex rounded-md border border-gray-300 p-0.5" role="group" aria-label="Вид списка">
        <button
          type="button"
          onClick={() => setView("table")}
          aria-pressed={view === "table"}
          title="Таблица"
          className={`rounded px-2 py-1 ${view === "table" ? "bg-gray-100 text-gray-900" : "text-gray-400 hover:text-gray-700"}`}
        >
          <List className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setView("cards")}
          aria-pressed={view === "cards"}
          title="Карточки"
          className={`rounded px-2 py-1 ${view === "cards" ? "bg-gray-100 text-gray-900" : "text-gray-400 hover:text-gray-700"}`}
        >
          <LayoutGrid className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
