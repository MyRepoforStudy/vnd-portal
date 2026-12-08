import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, handleApiError } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { toCsv } from "@/lib/csv";
import { formatDateTime } from "@/lib/format";
import {
  AUDIT_ACTION_LABELS,
  auditWhere,
  describeAuditDetails,
  describeAuditTargets,
  targetLabel,
  type AuditFilters,
} from "@/lib/audit-display";

// Keeps a single export bounded in memory; narrow the date range for more.
const MAX_ROWS = 50_000;

export async function GET(request: NextRequest) {
  try {
    const session = await requireAdmin();
    const sp = request.nextUrl.searchParams;
    const filters: AuditFilters = {
      action: sp.get("action") || undefined,
      actorId: sp.get("actorId") || undefined,
      from: sp.get("from") || undefined,
      to: sp.get("to") || undefined,
    };

    const entries = await prisma.auditLog.findMany({
      where: auditWhere(filters),
      orderBy: { createdAt: "desc" },
      take: MAX_ROWS,
      include: { actor: { select: { fullName: true, ldapUid: true, department: true } } },
    });
    const targets = await describeAuditTargets(entries);

    const rows: (string | null)[][] = [
      ["Дата и время (Алматы)", "Пользователь", "Логин", "Отдел", "Действие", "Объект", "Подробности"],
      ...entries.map((e) => [
        formatDateTime(e.createdAt),
        e.actor.fullName,
        e.actor.ldapUid,
        e.actor.department,
        AUDIT_ACTION_LABELS[e.action],
        targetLabel(targets, e),
        describeAuditDetails(e.action, e.metadata),
      ]),
    ];
    if (entries.length === MAX_ROWS) {
      rows.push([`Выгрузка ограничена ${MAX_ROWS} записями - сузьте период, чтобы получить остальные.`]);
    }

    await logAudit(prisma, session.user.id, "EXPORT_AUDIT_LOG", undefined, {
      rows: entries.length,
      filters: Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
    });

    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(toCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="audit-log-${stamp}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
