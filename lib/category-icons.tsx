import {
  BookOpen,
  Building2,
  FileSpreadsheet,
  Folder,
  Landmark,
  Scale,
  ShieldCheck,
  Users,
  Wallet,
  Workflow,
  type LucideIcon,
} from "lucide-react";

// Category.icon stores one of these keys. Usable from server and client
// components alike (no server-only imports).
export const CATEGORY_ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  scale: { icon: Scale, label: "Весы" },
  workflow: { icon: Workflow, label: "Процесс" },
  book: { icon: BookOpen, label: "Книга" },
  users: { icon: Users, label: "Люди" },
  shield: { icon: ShieldCheck, label: "Щит" },
  wallet: { icon: Wallet, label: "Кошелёк" },
  bank: { icon: Landmark, label: "Банк" },
  building: { icon: Building2, label: "Здание" },
  template: { icon: FileSpreadsheet, label: "Бланк" },
  folder: { icon: Folder, label: "Папка" },
};

export function categoryIcon(key: string | null | undefined): LucideIcon {
  return (key && CATEGORY_ICONS[key]?.icon) || Folder;
}

export function CategoryIcon({ icon, className }: { icon: string | null | undefined; className?: string }) {
  const Icon = categoryIcon(icon);
  return <Icon className={className} aria-hidden="true" />;
}
