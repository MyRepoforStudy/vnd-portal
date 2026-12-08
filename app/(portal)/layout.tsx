import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Header } from "@/components/layout/header";
import { IconSidebar } from "@/components/layout/icon-sidebar";
import { SideDecoration } from "@/components/layout/side-decoration";
import { ToastProvider } from "@/components/ui/toast-provider";
import { getTheme } from "@/lib/theme";
import { getTopCategories } from "@/lib/categories";

// The full shell (Header + IconSidebar, i.e. every nav item and every piece
// of chrome that could leak the existence of documents/categories) lives
// only under this layout. A Role.NONE user is redirected out before any of
// it renders. This check is the NONE gate - middleware.ts deliberately
// doesn't look at roles (see the comment there).
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session) {
    redirect("/login");
  }
  if (session.user.role === "NONE") {
    redirect("/access-pending");
  }

  const theme = getTheme();
  const topCategories = await getTopCategories();

  return (
    <ToastProvider>
      <SideDecoration />
      <div className="min-h-screen">
        <Header session={session} theme={theme} />
        <div className="mx-auto flex max-w-[1600px]">
          <IconSidebar
            role={session.user.role}
            topCategories={topCategories.map(({ id, name, slug, icon }) => ({ id, name, slug, icon }))}
          />
          <main className="page-transition min-w-0 flex-1 px-6 py-6 lg:px-10">{children}</main>
        </div>
      </div>
    </ToastProvider>
  );
}
