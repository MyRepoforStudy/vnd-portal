import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const ACTION_LABELS: Record<string, string> = {
  LOGIN: "Вход",
  LOGOUT: "Выход",
  VIEW_DOCUMENT: "Просмотр документа",
  DOWNLOAD_DOCUMENT: "Скачивание документа",
  CREATE_DOCUMENT: "Создание документа",
  UPDATE_DOCUMENT: "Изменение документа",
  CREATE_VERSION: "Создание версии",
  SUBMIT_VERSION: "Отправка на согласование",
  PUBLISH_VERSION: "Публикация версии",
  REJECT_VERSION: "Возврат в черновик",
  ARCHIVE_VERSION: "Архивация версии",
  CREATE_CATEGORY: "Создание категории",
  UPDATE_CATEGORY: "Изменение категории",
  ROLE_CHANGE: "Изменение роли",
  ACCESS_REQUEST_CREATED: "Заявка на доступ",
  ACCESS_REQUEST_APPROVED: "Заявка одобрена",
  ACCESS_REQUEST_REJECTED: "Заявка отклонена",
};

export default async function AdminAuditLogPage() {
  const session = await getServerSession(authOptions);
  if (session!.user.role !== "ADMIN") redirect("/");

  const entries = await prisma.auditLog.findMany({
    include: { actor: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <div className="space-y-6">
      <h1 className="text-lg font-semibold text-gray-900">Журнал аудита</h1>
      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-400">
            <tr>
              <th className="px-4 py-2 font-medium">Время</th>
              <th className="px-4 py-2 font-medium">Пользователь</th>
              <th className="px-4 py-2 font-medium">Действие</th>
              <th className="px-4 py-2 font-medium">Объект</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {entries.map((e) => (
              <tr key={e.id}>
                <td className="whitespace-nowrap px-4 py-3 text-gray-500">
                  {new Intl.DateTimeFormat("ru-RU", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  }).format(e.createdAt)}
                </td>
                <td className="px-4 py-3 text-gray-900">{e.actor.fullName}</td>
                <td className="px-4 py-3 text-gray-600">{ACTION_LABELS[e.action] ?? e.action}</td>
                <td className="px-4 py-3 text-xs text-gray-400">
                  {e.targetType ? `${e.targetType}:${e.targetId}` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
