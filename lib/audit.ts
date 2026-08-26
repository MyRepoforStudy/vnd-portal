import type { AuditAction, Prisma, PrismaClient } from "@prisma/client";

type PrismaLike = PrismaClient | Prisma.TransactionClient;

/**
 * Takes the Prisma client/transaction explicitly (no import-the-singleton
 * default) so callers running inside prisma.$transaction() pass `tx` -
 * calling the global `prisma` singleton from inside an active interactive
 * transaction acquires a second pool connection while the first is held
 * open, which stalls until the transaction's timeout fires (hit this for
 * real: publish/submit transitions in lib/document-state-machine.ts).
 */
export async function logAudit(
  client: PrismaLike,
  actorId: string,
  action: AuditAction,
  target?: { type: string; id: string },
  metadata?: Prisma.InputJsonValue
) {
  await client.auditLog.create({
    data: {
      actorId,
      action,
      targetType: target?.type,
      targetId: target?.id,
      metadata,
    },
  });
}
