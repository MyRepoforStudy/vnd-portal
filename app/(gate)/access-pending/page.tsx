import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AccessRequestForm } from "@/components/access/access-request-form";

// The one page a Role.NONE user can ever reach. No document, category, or
// counts data is fetched or rendered here - only the user's own pending
// access-request state.
export default async function AccessPendingPage() {
  const session = await getServerSession(authOptions);
  const userId = session!.user.id;

  const pending = await prisma.accessRequest.findFirst({
    where: { requesterId: userId, type: "ROLE_GRANT", status: "PENDING" },
  });

  return (
    <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
      <h1 className="mb-1 text-xl font-semibold text-gray-900">Доступ не предоставлен</h1>
      <p className="mb-6 text-sm text-gray-500">
        Ваша учётная запись подтверждена, но администратор ещё не выдал вам роль в Базе внутренних документов.
        Отправьте заявку — как только доступ откроют, документы появятся здесь автоматически.
      </p>
      <AccessRequestForm hasPending={!!pending} />
    </div>
  );
}
