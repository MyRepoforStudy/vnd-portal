import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AccessRequestActions } from "@/components/admin/access-request-actions";

const STATUS_LABELS: Record<string, string> = { PENDING: "Ожидает", APPROVED: "Одобрена", REJECTED: "Отклонена" };

export default async function AdminAccessRequestsPage() {
  const session = await getServerSession(authOptions);
  if (session!.user.role !== "ADMIN") redirect("/");

  const requests = await prisma.accessRequest.findMany({
    include: { requester: true, document: true, decidedBy: true },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 100,
  });

  return (
    <div className="space-y-6">
      <h1 className="text-lg font-semibold text-gray-900">Заявки на доступ</h1>
      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-400">
            <tr>
              <th className="px-4 py-2 font-medium">Пользователь</th>
              <th className="px-4 py-2 font-medium">Тип</th>
              <th className="px-4 py-2 font-medium">Комментарий</th>
              <th className="px-4 py-2 font-medium">Статус</th>
              <th className="px-4 py-2 font-medium">Действия</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {requests.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-gray-900">{r.requester.fullName}</p>
                  <p className="text-xs text-gray-500">{r.requester.email}</p>
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {r.type === "ROLE_GRANT" ? "Базовый доступ (VIEWER)" : `Доступ к документу: ${r.document?.title ?? "—"}`}
                </td>
                <td className="px-4 py-3 max-w-xs truncate text-gray-500">{r.message ?? "—"}</td>
                <td className="px-4 py-3 text-gray-600">
                  {STATUS_LABELS[r.status]}
                  {r.decidedBy && <span className="ml-1 text-xs text-gray-400">({r.decidedBy.fullName})</span>}
                </td>
                <td className="px-4 py-3">
                  {r.status === "PENDING" ? (
                    <AccessRequestActions requestId={r.id} />
                  ) : (
                    <span className="text-xs text-gray-400">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
