import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Users, ClipboardList, History } from "lucide-react";

export default async function AdminPage() {
  const session = await getServerSession(authOptions);
  if (session!.user.role !== "ADMIN") redirect("/");

  const [pendingRequests, noneUsers] = await Promise.all([
    prisma.accessRequest.count({ where: { status: "PENDING" } }),
    prisma.user.count({ where: { role: "NONE" } }),
  ]);

  const cards = [
    {
      href: "/admin/users",
      icon: Users,
      title: "Пользователи и роли",
      description: `${noneUsers} без доступа`,
    },
    {
      href: "/admin/access-requests",
      icon: ClipboardList,
      title: "Заявки на доступ",
      description: `${pendingRequests} в очереди`,
    },
    {
      href: "/admin/audit-log",
      icon: History,
      title: "Журнал аудита",
      description: "Вход, просмотры, публикации",
    },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-lg font-semibold text-gray-900">Администрирование</h1>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <Link
            key={c.href}
            href={c.href}
            className="flex items-start gap-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm transition hover:border-brand-300 hover:shadow"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600">
              <c.icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-900">{c.title}</p>
              <p className="text-xs text-gray-500">{c.description}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
