"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  FolderTree,
  Star,
  FilePlus2,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@prisma/client";
import type { CategoryTreeItem } from "@/lib/categories";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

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
  topCategories: CategoryTreeItem[];
}) {
  const pathname = usePathname();
  const isHrPlus = role === "HR" || role === "ADMIN";
  const isAdmin = role === "ADMIN";

  const links = [
    { href: "/", label: "Главная", icon: Home },
    { href: "/documents", label: "Все документы", icon: FolderTree },
    { href: "/favorites", label: "Избранное", icon: Star },
  ];

  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-gray-200 bg-white py-4 sm:flex">
      <div className="flex flex-1 flex-col gap-1 overflow-y-auto px-3">
        {links.map((link) => (
          <NavRow key={link.href} {...link} active={isActive(pathname, link.href)} />
        ))}

        {topCategories.length > 0 && (
          <>
            <div className="px-3 pb-1 pt-4 text-xs font-medium uppercase tracking-wide text-gray-400">
              Категории
            </div>
            {topCategories.map((cat) => (
              <NavRow
                key={cat.id}
                href={`/documents?category=${cat.slug}`}
                label={cat.name}
                icon={FolderTree}
                active={pathname === "/documents" && false}
              />
            ))}
          </>
        )}

        {isHrPlus && (
          <>
            <div className="px-3 pb-1 pt-4 text-xs font-medium uppercase tracking-wide text-gray-400">
              Управление
            </div>
            <NavRow
              href="/documents/new"
              label="Новый документ"
              icon={FilePlus2}
              active={isActive(pathname, "/documents/new")}
            />
            <NavRow
              href="/categories"
              label="Категории"
              icon={FolderTree}
              active={isActive(pathname, "/categories")}
            />
          </>
        )}
      </div>

      {isAdmin && (
        <div className="shrink-0 border-t border-gray-200 px-3 pt-3">
          <NavRow href="/admin" label="Администрирование" icon={ShieldCheck} active={isActive(pathname, "/admin")} />
        </div>
      )}
    </aside>
  );
}
