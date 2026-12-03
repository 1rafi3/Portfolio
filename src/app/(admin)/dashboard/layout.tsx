import type { Metadata } from "next";

import { requireAdminSession } from "@/lib/auth/session";
import { AdminHeader } from "@/components/admin/AdminHeader";
import { AdminSidebar } from "@/components/admin/AdminSidebar";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const admin = await requireAdminSession();
  const brandInitial = admin.name.trim().charAt(0).toUpperCase() || "A";

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <AdminSidebar brandInitial={brandInitial} adminRole={admin.role} />
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminHeader admin={admin} />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
