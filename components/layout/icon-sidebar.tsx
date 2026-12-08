"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Clock, FilePlus2, FolderTree, Home, ShieldCheck, Star, type LucideIcon } from "lucide-react";
import type { Role } from "@prisma/client";
import { categoryIcon } from "@/lib/category-icons";

function NavRow({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-none px-3 py-2.5 text-sm transition ${
        active ? "bg-brand-600 font-medium text-white" : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
      }`}
    >
      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </Link>
  );
}

export function IconSidebar({
  role,
  topCategories,
}: {
  role: Role;
  topCategories: { id: string; name: string; slug: string; icon: string | null }[];
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentCategory = pathname === "/documents" ? searchParams.get("category") : null;
  const isHrPlus = role === "HR" || role === "ADMIN";
  const isAdmin = role === "ADMIN";

  // "/documents" with ?category= is a category page, not "all documents".
  const onAllDocuments = pathname === "/documents" && !currentCategory;
  const links = [
    { href: "/", label: "Главная", icon: Home, active: pathname === "/" },
    { href: "/documents", label: "Все документы", icon: FolderTree, active: onAllDocuments },
    { href: "/favorites", label: "Избранное", icon: Star, active: pathname.startsWith("/favorites") },
    { href: "/recent", label: "Недавно открытые", icon: Clock, active: pathname.startsWith("/recent") },
  ];

  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-gray-200 bg-white py-4 sm:flex">
      <div className="flex flex-1 flex-col gap-1 overflow-y-auto px-3">
        {links.map((link) => (
          <NavRow key={link.href} {...link} />
        ))}

        {topCategories.length > 0 && (
          <>
            <div className="px-3 pb-1 pt-4 text-xs font-medium uppercase tracking-wide text-gray-400">Категории</div>
            {topCategories.map((cat) => (
              <NavRow
                key={cat.id}
                href={`/documents?category=${cat.slug}`}
                label={cat.name}
                icon={categoryIcon(cat.icon)}
                active={currentCategory === cat.slug}
              />
            ))}
          </>
        )}

        {isHrPlus && (
          <>
            <div className="px-3 pb-1 pt-4 text-xs font-medium uppercase tracking-wide text-gray-400">Управление</div>
            <NavRow
              href="/documents/new"
              label="Новый документ"
              icon={FilePlus2}
              active={pathname.startsWith("/documents/new")}
            />
            <NavRow href="/categories" label="Категории" icon={FolderTree} active={pathname.startsWith("/categories")} />
          </>
        )}
      </div>

      {isAdmin && (
        <div className="shrink-0 border-t border-gray-200 px-3 pt-3">
          <NavRow href="/admin" label="Администрирование" icon={ShieldCheck} active={pathname.startsWith("/admin")} />
        </div>
      )}
    </aside>
  );
}
