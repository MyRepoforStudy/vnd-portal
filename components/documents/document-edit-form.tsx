"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast-provider";

const inputClass =
  "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

export function DocumentEditForm({
  documentId,
  categories,
  departments,
  initial,
}: {
  documentId: string;
  /** In tree order, with full-path names. */
  categories: { id: string; name: string }[];
  departments: string[];
  initial: {
    title: string;
    description: string | null;
    keywords: string | null;
    ownerDepartment: string | null;
    documentNumber: string | null;
    categoryId: string;
    isRestricted: boolean;
    /** "YYYY-MM-DD" or "" */
    reviewDueAt: string;
    /** "YYYY-MM-DD" or "" - of the current edition (see currentVersionNumber) */
    effectiveFrom: string;
    currentVersionNumber: number | null;
  };
}) {
  const router = useRouter();
  const showToast = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const form = new FormData(event.currentTarget);
    const res = await fetch(`/api/documents/${documentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: form.get("title"),
        description: form.get("description") ?? "",
        keywords: form.get("keywords") ?? "",
        ownerDepartment: form.get("ownerDepartment") ?? "",
        documentNumber: form.get("documentNumber") || null,
        categoryId: form.get("categoryId"),
        isRestricted: form.get("isRestricted") === "true",
        reviewDueAt: form.get("reviewDueAt") ?? "",
        ...(initial.currentVersionNumber !== null ? { effectiveFrom: form.get("effectiveFrom") ?? "" } : {}),
      }),
    });

    setIsSubmitting(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Не удалось сохранить изменения");
      return;
    }
    // Stays on the page: the access settings below depend on "restricted".
    showToast("Изменения сохранены", "success");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <div>
        <label htmlFor="title" className="mb-1 block text-sm font-medium text-gray-700">
          Название
        </label>
        <input id="title" name="title" type="text" required defaultValue={initial.title} className={inputClass} />
      </div>
      <div>
        <label htmlFor="ownerDepartment" className="mb-1 block text-sm font-medium text-gray-700">
          Ответственное подразделение
        </label>
        <input
          id="ownerDepartment"
          name="ownerDepartment"
          type="text"
          list="owner-departments"
          defaultValue={initial.ownerDepartment ?? ""}
          className={inputClass}
        />
        <datalist id="owner-departments">
          {departments.map((d) => (
            <option key={d} value={d} />
          ))}
        </datalist>
      </div>
      <div>
        <label htmlFor="description" className="mb-1 block text-sm font-medium text-gray-700">
          Краткое описание
        </label>
        <textarea
          id="description"
          name="description"
          rows={3}
          defaultValue={initial.description ?? ""}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="keywords" className="mb-1 block text-sm font-medium text-gray-700">
          Ключевые слова
        </label>
        <input
          id="keywords"
          name="keywords"
          type="text"
          placeholder="Через запятую"
          defaultValue={initial.keywords ?? ""}
          className={inputClass}
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="documentNumber" className="mb-1 block text-sm font-medium text-gray-700">
            Номер документа
          </label>
          <input
            id="documentNumber"
            name="documentNumber"
            type="text"
            defaultValue={initial.documentNumber ?? ""}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="categoryId" className="mb-1 block text-sm font-medium text-gray-700">
            Категория
          </label>
          <select id="categoryId" name="categoryId" defaultValue={initial.categoryId} required className={inputClass}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        {initial.currentVersionNumber !== null && (
          <div>
            <label htmlFor="effectiveFrom" className="mb-1 block text-sm font-medium text-gray-700">
              Дата вступления в силу (редакция v{initial.currentVersionNumber})
            </label>
            <input
              id="effectiveFrom"
              name="effectiveFrom"
              type="date"
              defaultValue={initial.effectiveFrom}
              className={inputClass}
            />
          </div>
        )}
        <div>
          <label htmlFor="reviewDueAt" className="mb-1 block text-sm font-medium text-gray-700">
            Срок пересмотра
          </label>
          <input
            id="reviewDueAt"
            name="reviewDueAt"
            type="date"
            defaultValue={initial.reviewDueAt}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-gray-500">
            Если документ пересмотрен без изменений — просто перенесите дату.
          </p>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          name="isRestricted"
          value="true"
          defaultChecked={initial.isRestricted}
          className="rounded border-gray-300"
        />
        Ограниченный доступ (только отделам и сотрудникам из списка ниже)
      </label>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={isSubmitting}
        className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-700 disabled:opacity-50"
      >
        {isSubmitting ? "Сохранение..." : "Сохранить"}
      </button>
    </form>
  );
}
