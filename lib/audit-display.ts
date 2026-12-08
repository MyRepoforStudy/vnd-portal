import type { AuditAction, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ROLE_LABELS } from "@/lib/roles";
import { endOfAppDay, pluralRu, startOfAppDay } from "@/lib/format";

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  LOGIN: "Вход",
  LOGOUT: "Выход",
  VIEW_DOCUMENT: "Просмотр карточки документа",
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
  GRANT_DOCUMENT_ACCESS: "Выдан доступ к документу",
  REVOKE_DOCUMENT_ACCESS: "Отозван доступ к документу",
  EXPORT_AUDIT_LOG: "Выгрузка журнала аудита",
  DELETE_DOCUMENT: "Удаление документа",
  RESTORE_DOCUMENT: "Восстановление документа",
  DELETE_CATEGORY: "Удаление категории",
};

const DOCUMENT_FIELD_LABELS: Record<string, string> = {
  title: "название",
  documentNumber: "номер",
  description: "описание",
  keywords: "ключевые слова",
  ownerDepartment: "подразделение",
  categoryId: "категория",
  isRestricted: "ограничение доступа",
  reviewDueAt: "срок пересмотра",
  effectiveFrom: "дата вступления в силу",
};

export interface AuditFilters {
  action?: string;
  actorId?: string;
  from?: string;
  to?: string;
}

/** Shared by the audit-log page and its CSV export so both always apply identical filters. */
export function auditWhere(filters: AuditFilters): Prisma.AuditLogWhereInput {
  const action =
    filters.action && filters.action in AUDIT_ACTION_LABELS ? (filters.action as AuditAction) : undefined;
  const from = filters.from ? startOfAppDay(filters.from) : null;
  const to = filters.to ? endOfAppDay(filters.to) : null;
  return {
    action,
    actorId: filters.actorId || undefined,
    createdAt: from || to ? { gte: from ?? undefined, lte: to ?? undefined } : undefined,
  };
}

type TargetRef = { targetType: string | null; targetId: string | null };

const key = (type: string, id: string) => `${type}:${id}`;

/**
 * Turns raw (targetType, targetId) pairs into what a person reading the
 * audit log needs - a document title rather than a cuid. One query per
 * target type for the whole page/export, not one per row. Targets that no
 * longer exist fall back to "Type:id".
 */
export async function describeAuditTargets(entries: TargetRef[]): Promise<Map<string, string>> {
  const idsByType = new Map<string, Set<string>>();
  for (const e of entries) {
    if (!e.targetType || !e.targetId) continue;
    if (!idsByType.has(e.targetType)) idsByType.set(e.targetType, new Set());
    idsByType.get(e.targetType)!.add(e.targetId);
  }
  const ids = (type: string) => Array.from(idsByType.get(type) ?? []);
  const result = new Map<string, string>();

  const [documents, versions, users, requests, categories] = await Promise.all([
    ids("Document").length
      ? prisma.document.findMany({
          where: { id: { in: ids("Document") } },
          select: { id: true, title: true, documentNumber: true },
        })
      : [],
    ids("DocumentVersion").length
      ? prisma.documentVersion.findMany({
          where: { id: { in: ids("DocumentVersion") } },
          select: { id: true, versionNumber: true, document: { select: { title: true, documentNumber: true } } },
        })
      : [],
    ids("User").length
      ? prisma.user.findMany({
          where: { id: { in: ids("User") } },
          select: { id: true, fullName: true, ldapUid: true },
        })
      : [],
    ids("AccessRequest").length
      ? prisma.accessRequest.findMany({
          where: { id: { in: ids("AccessRequest") } },
          select: { id: true, requester: { select: { fullName: true } }, document: { select: { title: true } } },
        })
      : [],
    ids("Category").length
      ? prisma.category.findMany({ where: { id: { in: ids("Category") } }, select: { id: true, name: true } })
      : [],
  ]);

  const docLabel = (d: { title: string; documentNumber: string | null }) =>
    d.documentNumber ? `${d.title} (№ ${d.documentNumber})` : d.title;

  for (const d of documents) result.set(key("Document", d.id), docLabel(d));
  for (const v of versions) result.set(key("DocumentVersion", v.id), `${docLabel(v.document)}, v${v.versionNumber}`);
  for (const u of users) result.set(key("User", u.id), `${u.fullName} (${u.ldapUid})`);
  for (const r of requests) {
    result.set(
      key("AccessRequest", r.id),
      r.document ? `${r.requester.fullName} → ${r.document.title}` : `${r.requester.fullName} → базовый доступ`
    );
  }
  for (const c of categories) result.set(key("Category", c.id), `Категория «${c.name}»`);

  return result;
}

const DELETED_TARGET_LABELS: Record<string, string> = {
  Document: "Документ (удалён из базы)",
  DocumentVersion: "Редакция (удалена из базы)",
  User: "Пользователь (удалён)",
  AccessRequest: "Заявка (удалена)",
  Category: "Категория (удалена)",
};

export function targetLabel(targets: Map<string, string>, entry: TargetRef): string {
  if (!entry.targetType || !entry.targetId) return "";
  return (
    targets.get(key(entry.targetType, entry.targetId)) ??
    DELETED_TARGET_LABELS[entry.targetType] ??
    `${entry.targetType}:${entry.targetId}`
  );
}

function asRecord(metadata: Prisma.JsonValue | null): Record<string, unknown> | null {
  return metadata && typeof metadata === "object" && !Array.isArray(metadata)
    ? (metadata as Record<string, unknown>)
    : null;
}

/** Human-readable summary of an entry's metadata, where the action records any. */
export function describeAuditDetails(action: AuditAction, metadata: Prisma.JsonValue | null): string {
  const m = asRecord(metadata);
  if (!m) return "";
  switch (action) {
    case "ROLE_CHANGE": {
      const from = ROLE_LABELS[m.from as keyof typeof ROLE_LABELS] ?? String(m.from);
      const to = ROLE_LABELS[m.to as keyof typeof ROLE_LABELS] ?? String(m.to);
      return `${from} → ${to}`;
    }
    case "DOWNLOAD_DOCUMENT":
      return m.inline ? "открыт в браузере" : "";
    case "GRANT_DOCUMENT_ACCESS":
    case "REVOKE_DOCUMENT_ACCESS":
      return m.granteeType === "DEPARTMENT" ? `отдел «${m.department}»` : `сотрудник ${m.fullName ?? m.ldapUid}`;
    case "UPDATE_DOCUMENT":
      return Array.isArray(m.changed) && m.changed.length
        ? `изменено: ${m.changed.map((f) => DOCUMENT_FIELD_LABELS[String(f)] ?? String(f)).join(", ")}`
        : "";
    case "DELETE_CATEGORY":
      return m.name ? `«${m.name}»` : "";
    case "EXPORT_AUDIT_LOG": {
      const rows = Number(m.rows) || 0;
      return `${rows} ${pluralRu(rows, ["запись", "записи", "записей"])}`;
    }
    default:
      return "";
  }
}
