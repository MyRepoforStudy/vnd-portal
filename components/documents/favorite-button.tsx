"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";

export function FavoriteButton({ documentId, initial }: { documentId: string; initial: boolean }) {
  const [isFavorite, setIsFavorite] = useState(initial);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const showToast = useToast();

  function toggle() {
    if (isPending) return;
    const next = !isFavorite;
    setIsFavorite(next);
    startTransition(async () => {
      const res = await fetch("/api/favorites", {
        method: next ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId }),
      });
      if (!res.ok) {
        setIsFavorite(!next);
        showToast("Не удалось обновить избранное");
        return;
      }
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={isPending}
      aria-pressed={isFavorite}
      className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm transition ${
        isFavorite
          ? "border-amber-300 bg-amber-50 text-amber-700"
          : "border-gray-200 text-gray-600 hover:bg-gray-50"
      }`}
    >
      <Star className="h-4 w-4" fill={isFavorite ? "currentColor" : "none"} aria-hidden="true" />
      {isFavorite ? "В избранном" : "В избранное"}
    </button>
  );
}
