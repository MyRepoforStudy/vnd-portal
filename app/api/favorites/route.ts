import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireViewerOrAbove, handleApiError } from "@/lib/rbac";

const schema = z.object({ documentId: z.string().min(1) });

export async function POST(request: NextRequest) {
  try {
    const session = await requireViewerOrAbove();
    const { documentId } = schema.parse(await request.json());
    const favorite = await prisma.favorite.upsert({
      where: { userId_documentId: { userId: session.user.id, documentId } },
      update: {},
      create: { userId: session.user.id, documentId },
    });
    return NextResponse.json(favorite, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await requireViewerOrAbove();
    const { documentId } = schema.parse(await request.json());
    await prisma.favorite.deleteMany({ where: { userId: session.user.id, documentId } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
