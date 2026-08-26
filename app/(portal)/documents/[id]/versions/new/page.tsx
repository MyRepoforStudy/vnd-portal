import { getServerSession } from "next-auth";
import { redirect, notFound } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { VersionCreateForm } from "@/components/documents/version-create-form";

export default async function NewVersionPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (session!.user.role !== "HR" && session!.user.role !== "ADMIN") {
    redirect(`/documents/${params.id}`);
  }

  const doc = await prisma.document.findUnique({ where: { id: params.id } });
  if (!doc) notFound();

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-lg font-semibold text-gray-900">Новая версия: {doc.title}</h1>
      <VersionCreateForm documentId={doc.id} defaultTitle={doc.title} />
    </div>
  );
}
