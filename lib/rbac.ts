import { getServerSession, type Session } from "next-auth";
import { NextResponse } from "next/server";
import { Prisma, type Role } from "@prisma/client";
import { ZodError } from "zod";
import { authOptions } from "@/lib/auth";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function requireSession(): Promise<Session> {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    throw new ApiError(401, "Unauthorized");
  }
  return session;
}

/** Throws 403 unless the caller's role is one of `roles`. NONE is never implicitly included. */
export async function requireRole(...roles: Role[]): Promise<Session> {
  const session = await requireSession();
  if (!roles.includes(session.user.role)) {
    throw new ApiError(403, "Forbidden");
  }
  return session;
}

export async function requireAdmin(): Promise<Session> {
  return requireRole("ADMIN");
}

export async function requireHrOrAdmin(): Promise<Session> {
  return requireRole("HR", "ADMIN");
}

/** Baseline "has any access at all" check - excludes Role.NONE. */
export async function requireViewerOrAbove(): Promise<Session> {
  return requireRole("VIEWER", "HR", "ADMIN");
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: "Ошибка валидации", details: error.flatten() },
      { status: 400 }
    );
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { error: "Запись с такими данными уже существует" },
        { status: 409 }
      );
    }
    if (error.code === "P2003") {
      return NextResponse.json(
        { error: "Запись используется в других данных, удаление невозможно" },
        { status: 409 }
      );
    }
    if (error.code === "P2025") {
      return NextResponse.json({ error: "Запись не найдена" }, { status: 404 });
    }
  }

  console.error(error);
  return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
}
