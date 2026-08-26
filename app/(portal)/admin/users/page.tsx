import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RoleSelect } from "@/components/admin/role-select";

export default async function AdminUsersPage() {
  const session = await getServerSession(authOptions);
  if (session!.user.role !== "ADMIN") redirect("/");

  const users = await prisma.user.findMany({ orderBy: [{ role: "asc" }, { fullName: "asc" }] });

  return (
    <div className="space-y-6">
      <h1 className="text-lg font-semibold text-gray-900">Пользователи и роли</h1>
      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-400">
            <tr>
              <th className="px-4 py-2 font-medium">Пользователь</th>
              <th className="px-4 py-2 font-medium">Логин LDAP</th>
              <th className="px-4 py-2 font-medium">Отдел</th>
              <th className="px-4 py-2 font-medium">Последний вход</th>
              <th className="px-4 py-2 font-medium">Роль</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-gray-900">{u.fullName}</p>
                  <p className="text-xs text-gray-500">{u.email}</p>
                </td>
                <td className="px-4 py-3 text-gray-600">{u.ldapUid}</td>
                <td className="px-4 py-3 text-gray-600">{u.department ?? "—"}</td>
                <td className="px-4 py-3 text-gray-500">
                  {u.lastLoginAt
                    ? new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" }).format(
                        u.lastLoginAt
                      )
                    : "—"}
                </td>
                <td className="px-4 py-3">
                  <RoleSelect userId={u.id} role={u.role} disabled={u.id === session!.user.id} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
