import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { SignOutButton } from "@/components/layout/sign-out-button";

// Deliberately minimal: no Header, no IconSidebar, no data fetching beyond
// the session itself. A Role.NONE user's entire reachable surface is this
// layout plus the one page inside it (/access-pending) - nothing here can
// leak document titles, category names, or counts.
export default async function GateLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session) {
    redirect("/login");
  }
  if (session.user.role !== "NONE") {
    redirect("/");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between border-b border-gray-200 px-6 py-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="BNK Commercial Bank" className="h-7 w-auto" />
        <SignOutButton />
      </header>
      <main className="flex flex-1 items-center justify-center px-4">{children}</main>
    </div>
  );
}
