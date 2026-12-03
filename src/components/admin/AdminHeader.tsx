import { LogOut, ShieldCheck } from "lucide-react";

import type { IAuthenticatedAdmin } from "@/lib/auth/auth-service";
import { logoutAction } from "@/lib/auth/actions";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { AdminHeaderTitle } from "./AdminHeaderTitle";
import { AdminMobileNav } from "./AdminMobileNav";
import { AdminSidebarNav } from "./AdminSidebar";

interface IAdminHeaderProps {
  admin: IAuthenticatedAdmin;
}

export function AdminHeader({ admin }: IAdminHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/95 px-4 py-3 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <AdminMobileNav>
            <AdminSidebarNav adminRole={admin.role} />
          </AdminMobileNav>
          <AdminHeaderTitle />
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-2 rounded-lg border border-border/70 bg-card/70 px-3 py-1.5 sm:flex">
            <ShieldCheck
              className="h-4 w-4 text-[color:var(--cyan-accent)]"
              aria-hidden="true"
            />
            <div className="text-left leading-tight">
              <p className="text-xs font-semibold text-foreground">{admin.name}</p>
              <p className="text-[10px] font-mono text-muted-foreground">
                @{admin.username} · {admin.role}
              </p>
            </div>
          </div>

          <ThemeToggle />

          <form action={logoutAction}>
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/70 bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring"
              aria-label="Log out"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Log Out</span>
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
