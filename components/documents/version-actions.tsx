"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast-provider";

const ACTION_LABELS: Record<string, string> = {
  submit: "Отправить на согласование",
  publish: "Опубликовать",
  reject: "Вернуть в черновик",
  discard: "Отклонить черновик",
  archive: "Архивировать",
};

export function VersionActions({ documentId, versionId, actions }: { documentId: string; versionId: string; actions: string[] }) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const showToast = useToast();

  function run(action: string) {
    if (isPending) return;
    startTransition(async () => {
      const res = await fetch(`/api/documents/${documentId}/versions/${versionId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        showToast(body.error ?? "Не удалось выполнить действие");
        return;
      }
      router.refresh();
    });
  }

  if (actions.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((action) => (
        <button
          key={action}
          type="button"
          disabled={isPending}
          onClick={() => run(action)}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition disabled:opacity-50 ${
            action === "publish"
              ? "bg-brand-600 text-white hover:bg-brand-700"
              : "border border-gray-200 text-gray-700 hover:bg-gray-50"
          }`}
        >
          {ACTION_LABELS[action] ?? action}
        </button>
      ))}
    </div>
  );
}
