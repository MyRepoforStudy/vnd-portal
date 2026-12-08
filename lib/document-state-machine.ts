import type { DocumentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { buildSearchText } from "@/lib/documents";

type Transition = "submit" | "publish" | "reject" | "discard" | "archive";

// DRAFT --submit--> ON_REVIEW --publish--> PUBLISHED --archive--> ARCHIVED
// DRAFT --discard--> ARCHIVED
// ON_REVIEW --reject--> DRAFT
const TRANSITIONS: Record<DocumentStatus, Partial<Record<Transition, DocumentStatus>>> = {
  DRAFT: { submit: "ON_REVIEW", discard: "ARCHIVED" },
  ON_REVIEW: { publish: "PUBLISHED", reject: "DRAFT" },
  PUBLISHED: { archive: "ARCHIVED" },
  ARCHIVED: {},
};

export function nextStatus(from: DocumentStatus, action: Transition): DocumentStatus | null {
  return TRANSITIONS[from][action] ?? null;
}

/**
 * Applies a state transition to a document version. HR/Admin may publish
 * their own version - there is no separate "reviewer" role in scope, so
 * self-publish is allowed by design (v1 decision; revisit if the bank later
 * wants four-eyes review).
 *
 * Publishing does two extra things atomically, in one transaction:
 * 1. archives any other version of the same document still marked PUBLISHED,
 *    so there is never more than one live published version;
 * 2. copies this version's title/summary onto the parent Document so list
 *    views (which only read Document, not DocumentVersion) stay current.
 */
export async function transitionVersion(
  versionId: string,
  action: Transition,
  actorId: string
) {
  return prisma.$transaction(async (tx) => {
    const version = await tx.documentVersion.findUnique({ where: { id: versionId } });
    if (!version) throw new ApiError(404, "Версия документа не найдена");

    const to = nextStatus(version.status, action);
    if (!to) {
      throw new ApiError(400, `Недопустимый переход "${action}" из статуса ${version.status}`);
    }

    const now = new Date();
    const data: Record<string, unknown> = { status: to };
    if (action === "submit") data.submittedAt = now;
    if (action === "reject") data.submittedAt = null;
    if (action === "discard" || action === "archive") data.archivedAt = now;
    if (action === "publish") {
      data.publishedAt = now;
      data.publishedById = actorId;
    }

    if (action === "publish") {
      await tx.documentVersion.updateMany({
        where: { documentId: version.documentId, status: "PUBLISHED", id: { not: versionId } },
        data: { status: "ARCHIVED", archivedAt: now },
      });
      // The new edition's title becomes the document's title (an edition
      // may rename the document), and the document's publication date moves.
      const doc = await tx.document.findUniqueOrThrow({ where: { id: version.documentId } });
      await tx.document.update({
        where: { id: version.documentId },
        data: {
          title: version.title,
          publishedAt: now,
          searchText: buildSearchText({ ...doc, title: version.title }),
        },
      });
    }

    const updated = await tx.documentVersion.update({ where: { id: versionId }, data });

    const auditAction =
      action === "submit"
        ? "SUBMIT_VERSION"
        : action === "publish"
          ? "PUBLISH_VERSION"
          : action === "reject"
            ? "REJECT_VERSION"
            : "ARCHIVE_VERSION";
    await logAudit(tx, actorId, auditAction, { type: "DocumentVersion", id: versionId });

    return updated;
  });
}
