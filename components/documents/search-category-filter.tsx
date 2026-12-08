"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Category chips over search results - only categories that contain hits. */
export function SearchCategoryFilter({ options }: { options: { slug: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = searchParams.get("category") ?? "";

  function select(slug: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (slug) params.set("category", slug);
    else params.delete("category");
    router.push(`${pathname}?${params.toString()}`);
  }

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1 text-xs transition ${
      active
        ? "border-brand-600 bg-brand-600 text-white"
        : "border-gray-200 bg-white text-gray-600 hover:border-brand-300 hover:text-brand-700"
    }`;

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Категория">
      <button type="button" onClick={() => select("")} className={chip(!current)} aria-pressed={!current}>
        Все категории
      </button>
      {options.map((o) => (
        <button
          key={o.slug}
          type="button"
          onClick={() => select(o.slug)}
          className={chip(current === o.slug)}
          aria-pressed={current === o.slug}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}
