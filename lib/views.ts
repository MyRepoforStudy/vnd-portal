import { prisma } from "@/lib/prisma";

/** Records that a user opened a document (feeds "Недавно открытые" and "Популярные"). */
export async function recordDocumentView(userId: string, documentId: string) {
  await prisma.documentView.upsert({
    where: { userId_documentId: { userId, documentId } },
    update: { viewCount: { increment: 1 }, lastViewedAt: new Date() },
    create: { userId, documentId },
  });
}
