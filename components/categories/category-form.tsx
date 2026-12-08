"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { CATEGORY_ICONS } from "@/lib/category-icons";

const inputClass =
  "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

export interface CategoryFormValues {
  id: string;
  name: string;
  icon: string | null;
  parentId: string | null;
  order: number;
}

/** Create (no `category`) or edit a category, incl. moving it under another parent. */
export function CategoryForm({
  parents,
  category,
}: {
  /** Allowed parents in tree order (when editing: excludes the category and its own subcategories). */
  parents: { id: string; name: string }[];
  category?: CategoryFormValues;
}) {
  const router = useRouter();
  const showToast = useToast();
  const [icon, setIcon] = useState<string>(category?.icon ?? "folder");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const form = new FormData(event.currentTarget);
    const res = await fetch(category ? `/api/categories/${category.id}` : "/api/categories", {
      method: category ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        parentId: form.get("parentId") || null,
        icon,
        order: Number(form.get("order") || 0),
      }),
    });

    setIsSubmitting(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Не удалось сохранить категорию");
      return;
    }
    showToast(category ? "Категория сохранена" : "Категория создана", "success");
    router.push("/categories");
    router.refresh();
  }

  async function handleDelete() {
    if (!category || !window.confirm(`Удалить категорию «${category.name}»?`)) return;
    setError(null);
    const res = await fetch(`/api/categories/${category.id}`, { method: "DELETE" });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Не удалось удалить категорию");
      return;
    }
    showToast("Категория удалена", "success");
    router.push("/categories");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <div>
        <label htmlFor="name" className="mb-1 block text-sm font-medium text-gray-700">
          Название
        </label>
        <input id="name" name="name" type="text" required defaultValue={category?.name} className={inputClass} />
      </div>

      <fieldset>
        <legend className="mb-1 block text-sm font-medium text-gray-700">Иконка</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(CATEGORY_ICONS).map(([key, { icon: Icon, label }]) => (
            <button
              key={key}
              type="button"
              onClick={() => setIcon(key)}
              aria-pressed={icon === key}
              title={label}
              aria-label={label}
              className={`flex h-10 w-10 items-center justify-center rounded-md border transition ${
                icon === key
                  ? "border-brand-600 bg-brand-50 text-brand-600"
                  : "border-gray-200 text-gray-500 hover:border-gray-300 hover:text-gray-700"
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_8rem]">
        <div>
          <label htmlFor="parentId" className="mb-1 block text-sm font-medium text-gray-700">
            Родительская категория
          </label>
          <select id="parentId" name="parentId" defaultValue={category?.parentId ?? ""} className={inputClass}>
            <option value="">— верхний уровень —</option>
            {parents.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="order" className="mb-1 block text-sm font-medium text-gray-700">
            Порядок
          </label>
          <input id="order" name="order" type="number" min={0} defaultValue={category?.order ?? 0} className={inputClass} />
        </div>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex items-center justify-between gap-3">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-700 disabled:opacity-50"
        >
          {isSubmitting ? "Сохранение..." : category ? "Сохранить" : "Создать"}
        </button>
        {category && (
          <button
            type="button"
            onClick={handleDelete}
            className="flex items-center gap-1.5 rounded-md px-3 py-2 text-sm text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Удалить категорию
          </button>
        )}
      </div>
      {category && (
        <p className="text-xs text-gray-500">Удалить можно только пустую категорию — без документов и подкатегорий.</p>
      )}
    </form>
  );
}
