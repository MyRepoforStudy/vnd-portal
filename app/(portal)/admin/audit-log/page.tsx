import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { Download } from "lucide-react";
import type { AuditAction } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/format";
import {
  AUDIT_ACTION_LABELS,
  auditWhere,
  describeAuditDetails,
  describeAuditTargets,
  targetLabel,
  type AuditFilters,
} from "@/lib/audit-display";
import { AuditLogFilters } from "@/components/admin/audit-log-filters";

const PAGE_SIZE = 100;

export default async function AdminAuditLogPage({
  searchParams,
}: {
  searchParams: AuditFilters & { page?: string };
}) {
  const session = await getServerSession(authOptions);
  if (session!.user.role !== "ADMIN") redirect("/");

  const filters: AuditFilters = {
    action: searchParams.action,
    actorId: searchParams.actorId,
    from: searchParams.from,
    to: searchParams.to,
  };
  const where = auditWhere(filters);
  const page = Math.max(1, Number.parseInt(searchParams.page ?? "1", 10) || 1);

  const [entries, total, actorRows] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: { actor: { select: { fullName: true, ldapUid: true } } },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.auditLog.count({ where }),
    prisma.user.findMany({
      where: { auditLogs: { some: {} } },
      select: { id: true, fullName: true },
      orderBy: { fullName: "asc" },
    }),
  ]);
  const targets = await describeAuditTargets(entries);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const query = (overrides: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...filters, ...overrides })) if (v) params.set(k, v);
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  };

  const actions = (Object.keys(AUDIT_ACTION_LABELS) as AuditAction[]).map((value) => ({
    value,
    label: AUDIT_ACTION_LABELS[value],
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">Журнал аудита</h1>
          <p className="text-sm text-gray-500">Время указано по Алматы. Найдено записей: {total}</p>
        </div>
        {/* A plain link, not fetch: the browser handles the file download itself. */}
        <a
          href={`/api/admin/audit-log/export${query({})}`}
          className="flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Выгрузить в Excel (CSV)
        </a>
      </div>

      <AuditLogFilters actions={actions} actors={actorRows} />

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
            {entries.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-gray-400">
                  Записей не найдено.
                </td>
              </tr>
            )}
            {entries.map((e) => {
              const details = describeAuditDetails(e.action, e.metadata);
              return (
                <tr key={e.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-gray-500">{formatDateTime(e.createdAt)}</td>
                  <td className="px-4 py-3">
                    <p className="text-gray-900">{e.actor.fullName}</p>
                    <p className="text-xs text-gray-400">{e.actor.ldapUid}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {AUDIT_ACTION_LABELS[e.action]}
                    {details && <span className="block text-xs text-gray-400">{details}</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{targetLabel(targets, e) || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <div className="flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={query({ page: String(page - 1) })} className="text-brand-600 hover:underline">
              ← Новее
            </Link>
          ) : (
            <span />
          )}
          <span className="text-gray-500">
            Страница {page} из {pageCount}
          </span>
          {page < pageCount ? (
            <Link href={query({ page: String(page + 1) })} className="text-brand-600 hover:underline">
              Старше →
            </Link>
          ) : (
            <span />
          )}
        </div>
      )}
    </div>
  );
}
