"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";

export function DeleteDocumentButton({ documentId, title }: { documentId: string; title: string }) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const showToast = useToast();

  function remove() {
    if (
      !window.confirm(
        `Удалить «${title}»?\n\nДокумент пропадёт из всех разделов и поиска. Файлы и история сохранятся — его можно будет восстановить в разделе «Удалённые».`
      )
    ) {
      return;
    }
    startTransition(async () => {
      const res = await fetch(`/api/documents/${documentId}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        showToast(body.error ?? "Не удалось удалить документ");
        return;
      }
      showToast("Документ удалён", "success");
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={remove}
      disabled={isPending}
      className="flex items-center gap-1.5 rounded-md border border-gray-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
    >
      <Trash2 className="h-4 w-4" aria-hidden="true" />
      Удалить
    </button>
  );
}

export function RestoreDocumentButton({ documentId }: { documentId: string }) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const showToast = useToast();

  function restore() {
    startTransition(async () => {
      const res = await fetch(`/api/documents/${documentId}/restore`, { method: "POST" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        showToast(body.error ?? "Не удалось восстановить документ");
        return;
      }
      showToast("Документ восстановлен", "success");
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={restore}
      disabled={isPending}
      className="flex items-center gap-1.5 rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
    >
      <RotateCcw className="h-4 w-4" aria-hidden="true" />
      Восстановить
    </button>
  );
}
