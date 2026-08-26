import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, handleApiError } from "@/lib/rbac";

export async function GET() {
  try {
    await requireAdmin();
    const requests = await prisma.accessRequest.findMany({
      include: { requester: true, document: true, decidedBy: true },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    });
    return NextResponse.json(requests);
  } catch (error) {
    return handleApiError(error);
  }
}
