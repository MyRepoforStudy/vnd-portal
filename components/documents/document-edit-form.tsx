"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast-provider";

export function DocumentEditForm({
  documentId,
  categories,
  initial,
}: {
  documentId: string;
  categories: { id: string; name: string }[];
  initial: { documentNumber: string | null; categoryId: string; isRestricted: boolean };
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
        documentNumber: form.get("documentNumber") || null,
        categoryId: form.get("categoryId"),
        isRestricted: form.get("isRestricted") === "true",
      }),
    });

    setIsSubmitting(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Не удалось сохранить изменения");
      return;
    }
    showToast("Изменения сохранены", "success");
    router.push(`/documents/${documentId}`);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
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
            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
        <div>
          <label htmlFor="categoryId" className="mb-1 block text-sm font-medium text-gray-700">
            Категория
          </label>
          <select
            id="categoryId"
            name="categoryId"
            defaultValue={initial.categoryId}
            required
            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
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
        Ограниченный доступ (только по явному разрешению)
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
