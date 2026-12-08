import { Search } from "lucide-react";

/** The large search box at the top of the library. A plain GET form: works before any JS loads. */
export function SearchHero({ defaultValue = "" }: { defaultValue?: string }) {
  return (
    <form action="/search" method="get" role="search" className="w-full">
      <div className="flex items-center gap-3 rounded-xl border border-gray-300 bg-white px-4 py-3 shadow-sm focus-within:border-brand-500 focus-within:ring-1 focus-within:ring-brand-500">
        <Search className="h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
        <input
          type="search"
          name="q"
          defaultValue={defaultValue}
          placeholder="Название, номер документа, подразделение или ключевые слова"
          aria-label="Поиск документов"
          className="w-full bg-transparent text-base text-gray-900 outline-none placeholder:text-gray-400"
        />
        <button
          type="submit"
          className="shrink-0 rounded-md bg-brand-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-700"
        >
          Найти
        </button>
      </div>
    </form>
  );
}
