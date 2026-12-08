"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast-provider";

export function DocumentCreateForm({ categories }: { categories: { id: string; name: string }[] }) {
  const router = useRouter();
  const showToast = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);
    const res = await fetch("/api/documents", { method: "POST", body: formData });

    setIsSubmitting(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Не удалось создать документ");
      return;
    }
    const created = await res.json();
    showToast("Документ создан как черновик", "success");
    router.push(`/documents/${created.id}`);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <div>
        <label htmlFor="title" className="mb-1 block text-sm font-medium text-gray-700">
          Название
        </label>
        <input
          id="title"
          name="title"
          type="text"
          required
          className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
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
            required
            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            <option value="">Выберите категорию</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="summary" className="mb-1 block text-sm font-medium text-gray-700">
          Краткое описание
        </label>
        <textarea
          id="summary"
          name="summary"
          rows={3}
          className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
      </div>
      <div>
        <label htmlFor="file" className="mb-1 block text-sm font-medium text-gray-700">
          Файл документа (PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, до 25 МБ)
        </label>
        <input
          id="file"
          name="file"
          type="file"
          required
          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
          className="w-full text-sm text-gray-600"
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="effectiveFrom" className="mb-1 block text-sm font-medium text-gray-700">
            Дата вступления в силу
          </label>
          <input
            id="effectiveFrom"
            name="effectiveFrom"
            type="date"
            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
        <div>
          <label htmlFor="reviewDueAt" className="mb-1 block text-sm font-medium text-gray-700">
            Срок пересмотра
          </label>
          <input
            id="reviewDueAt"
            name="reviewDueAt"
            type="date"
            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" name="isRestricted" value="true" className="rounded border-gray-300" />
        Ограниченный доступ (отделы и сотрудники с доступом настраиваются после создания)
      </label>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={isSubmitting}
        className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-700 disabled:opacity-50"
      >
        {isSubmitting ? "Создание..." : "Создать черновик"}
      </button>
    </form>
  );
}
