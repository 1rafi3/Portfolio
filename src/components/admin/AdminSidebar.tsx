import Link from "next/link";
import {
  Briefcase,
  ExternalLink,
  FileText,
  FolderKanban,
  GraduationCap,
  Home,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Mail,
  Settings,
  Share2,
  UserCircle,
  Wrench,
} from "lucide-react";

import { logoutAction } from "@/lib/auth/actions";
import type { AdminRole } from "@/db/schema";
import { canManageInboxAndSettings } from "@/lib/cms/admin-access";
import { AdminSidebarLink } from "./AdminSidebarLink";

export function AdminSidebarNav({
  onNavigate,
  adminRole,
}: {
  onNavigate?: () => void;
  adminRole: AdminRole;
}) {
  return (
    <div className="flex h-full flex-col justify-between gap-6">
      <div className="space-y-6">
        <div>
          <p className="mb-2 px-3 text-[11px] font-mono font-semibold uppercase tracking-wider text-muted-foreground">
            Portfolio CMS
          </p>
          <nav aria-label="Dashboard navigation" className="space-y-1">
            <AdminSidebarLink
              href="/dashboard"
              label="Overview"
              exact
              onNavigate={onNavigate}
              icon={<LayoutDashboard className="h-4 w-4" aria-hidden="true" />}
            />
            <AdminSidebarLink
              href="/dashboard/projects"
              label="Projects"
              onNavigate={onNavigate}
              icon={<FolderKanban className="h-4 w-4" aria-hidden="true" />}
            />
            <AdminSidebarLink
              href="/dashboard/skills"
              label="Skills"
              onNavigate={onNavigate}
              icon={<Wrench className="h-4 w-4" aria-hidden="true" />}
            />
            <AdminSidebarLink
              href="/dashboard/education"
              label="Education"
              onNavigate={onNavigate}
              icon={<GraduationCap className="h-4 w-4" aria-hidden="true" />}
            />
            <AdminSidebarLink
              href="/dashboard/experience"
              label="Experience"
              onNavigate={onNavigate}
              icon={<Briefcase className="h-4 w-4" aria-hidden="true" />}
            />
            <AdminSidebarLink
              href="/dashboard/profile"
              label="Profile & About"
              onNavigate={onNavigate}
              icon={<UserCircle className="h-4 w-4" aria-hidden="true" />}
            />
            <AdminSidebarLink
              href="/dashboard/homepage"
              label="Homepage"
              onNavigate={onNavigate}
              icon={<Home className="h-4 w-4" aria-hidden="true" />}
            />
            <AdminSidebarLink
              href="/dashboard/social-links"
              label="Social Links"
              onNavigate={onNavigate}
              icon={<Share2 className="h-4 w-4" aria-hidden="true" />}
            />
            <AdminSidebarLink
              href="/dashboard/resume"
              label="Resume"
              onNavigate={onNavigate}
              icon={<FileText className="h-4 w-4" aria-hidden="true" />}
            />
            <AdminSidebarLink
              href="/dashboard/media"
              label="Media Library"
              onNavigate={onNavigate}
              icon={<ImageIcon className="h-4 w-4" aria-hidden="true" />}
            />
            {canManageInboxAndSettings(adminRole) && (
              <>
                <AdminSidebarLink
                  href="/dashboard/messages"
                  label="Contact Inbox"
                  onNavigate={onNavigate}
                  icon={<Mail className="h-4 w-4" aria-hidden="true" />}
                />
                <AdminSidebarLink
                  href="/dashboard/settings"
                  label="SEO & Settings"
                  onNavigate={onNavigate}
                  icon={<Settings className="h-4 w-4" aria-hidden="true" />}
                />
              </>
            )}
          </nav>
        </div>
      </div>

      <div className="space-y-2 border-t border-border/60 pt-4">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
        >
          <span>View Public Site</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>

        <form action={logoutAction}>
          <button
            type="submit"
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Log Out</span>
          </button>
        </form>
      </div>
    </div>
  );
}

export function AdminSidebar({
  brandInitial,
  adminRole,
}: {
  brandInitial: string;
  adminRole: AdminRole;
}) {
  return (
    <aside className="hidden w-64 shrink-0 border-r border-border/60 bg-card/40 px-4 py-6 lg:flex lg:flex-col">
      <div className="mb-8 flex items-center gap-3 px-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[color:var(--cyan-accent)]/40 bg-[color:var(--cyan-accent)]/15 font-mono text-sm font-bold text-[color:var(--cyan-accent)]">
          {brandInitial}
        </div>
        <div>
          <p className="text-sm font-bold leading-tight text-foreground">Admin Panel</p>
          <p className="text-[11px] font-mono text-muted-foreground">Portfolio CMS</p>
        </div>
      </div>

      <AdminSidebarNav adminRole={adminRole} />
    </aside>
  );
}
