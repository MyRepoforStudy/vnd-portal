import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { LoginForm } from "@/components/auth/login-form";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { getTheme } from "@/lib/theme";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: { callbackUrl?: string };
}) {
  const session = await getServerSession(authOptions);
  if (session) {
    redirect("/");
  }

  const theme = getTheme();

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center justify-between">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="BNK Commercial Bank" className="h-7 w-auto" />
          <ThemeToggle theme={theme} />
        </div>
        <h1 className="mb-1 text-xl font-semibold text-gray-900">База внутренних документов</h1>
        <p className="mb-6 text-sm text-gray-500">Внутренние нормативные документы банка</p>
        <LoginForm callbackUrl={searchParams.callbackUrl ?? "/"} />
      </div>
    </div>
  );
}
