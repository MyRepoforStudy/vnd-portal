"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast-provider";

export function VersionCreateForm({ documentId, defaultTitle }: { documentId: string; defaultTitle: string }) {
  const router = useRouter();
  const showToast = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);
    const res = await fetch(`/api/documents/${documentId}/versions`, { method: "POST", body: formData });

    setIsSubmitting(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Не удалось создать версию");
      return;
    }
    showToast("Новая версия создана как черновик", "success");
    router.push(`/documents/${documentId}`);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <div>
        <label htmlFor="title" className="mb-1 block text-sm font-medium text-gray-700">
          Название редакции
        </label>
        <input
          id="title"
          name="title"
          type="text"
          required
          defaultValue={defaultTitle}
          className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
      </div>
      <div>
        <label htmlFor="summary" className="mb-1 block text-sm font-medium text-gray-700">
          Что изменилось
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
          Файл новой редакции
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
      <div className="sm:max-w-xs">
        <label htmlFor="effectiveFrom" className="mb-1 block text-sm font-medium text-gray-700">
          Дата вступления в силу новой редакции
        </label>
        <input
          id="effectiveFrom"
          name="effectiveFrom"
          type="date"
          className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={isSubmitting}
        className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-700 disabled:opacity-50"
      >
        {isSubmitting ? "Создание..." : "Создать черновик версии"}
      </button>
    </form>
  );
}
