import Link from "next/link";
import {
  Briefcase,
  FileText,
  FolderKanban,
  GraduationCap,
  Home,
  Image as ImageIcon,
  Layers,
  Mail,
  Share2,
  ShieldCheck,
  UserCircle,
  Wrench,
} from "lucide-react";

import { getAdminDashboardSummary } from "@/db/admin-queries";
import { requireAdminSession } from "@/lib/auth/session";
import { canManageInboxAndSettings } from "@/lib/cms/admin-access";

export const dynamic = "force-dynamic";

function formatTimestampUtc(date: Date | null): string {
  if (!date) return "First active session";
  return (
    new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "UTC",
    }).format(date) + " UTC"
  );
}

export default async function AdminDashboardPage() {
  const [admin, summary] = await Promise.all([
    requireAdminSession(),
    getAdminDashboardSummary(),
  ]);

  const metricCards = [
    {
      label: "Projects",
      value: summary.projectsCount,
      detail: `${summary.featuredProjectsCount} featured on homepage`,
      icon: FolderKanban,
      href: "/dashboard/projects",
    },
    {
      label: "Skills",
      value: summary.skillsCount,
      detail: `Across ${summary.skillCategoriesCount} categories`,
      icon: Wrench,
      href: "/dashboard/skills",
    },
    {
      label: "Education",
      value: summary.educationsCount,
      detail: "Academic credentials stored",
      icon: GraduationCap,
      href: "/dashboard/education",
    },
    {
      label: "Experience",
      value: summary.experiencesCount,
      detail: "Career timeline entries",
      icon: Briefcase,
      href: "/dashboard/experience",
    },
    {
      label: "Homepage Items",
      value: summary.homepageItemsCount,
      detail: "Philosophy, Value Props & Learning",
      icon: Home,
      href: "/dashboard/homepage",
    },
    {
      label: "Social Links",
      value: summary.socialLinksCount,
      detail: "Hero, Contact & Footer profiles",
      icon: Share2,
      href: "/dashboard/social-links",
    },
    {
      label: "Profile & About",
      value: "Active",
      detail: "Hero identity, bio, journey & goals",
      icon: UserCircle,
      href: "/dashboard/profile",
    },
    {
      label: "Resume PDF",
      value: summary.resumeAvailable ? "Available" : "Hidden",
      detail: "CV document, versions & highlights",
      icon: FileText,
      href: "/dashboard/resume",
    },
    {
      label: "Media Assets",
      value: summary.mediaAssetsCount,
      detail: "Cloudinary & asset references",
      icon: ImageIcon,
      href: "/dashboard/media",
    },
    {
      label: "Contact Messages",
      value: summary.contactMessagesCount,
      detail: `${summary.unreadMessagesCount} unread`,
      icon: Mail,
      href: canManageInboxAndSettings(admin.role) ? "/dashboard/messages" : null,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Authenticated Admin Overview Header */}
      <section className="glass-panel rounded-2xl p-6 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[color:var(--cyan-accent)]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Authenticated Session</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Welcome back, {admin.name}
            </h1>
            <p className="text-sm text-muted-foreground">
              Signed in as <span className="font-mono text-foreground">{admin.email}</span> (@
              {admin.username})
            </p>
          </div>

          <div className="flex flex-wrap gap-3 text-xs font-mono">
            <div className="rounded-xl border border-border/70 bg-muted/30 px-3.5 py-2">
              <span className="block text-[10px] uppercase text-muted-foreground">Role</span>
              <span className="font-semibold uppercase text-[color:var(--cyan-accent)]">
                {admin.role}
              </span>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/30 px-3.5 py-2">
              <span className="block text-[10px] uppercase text-muted-foreground">
                Session Valid Until
              </span>
              <span className="font-semibold text-foreground">
                {formatTimestampUtc(admin.sessionExpiresAt)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Database Summary Metric Cards */}
      <section aria-labelledby="portfolio-summary-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="portfolio-summary-heading"
              className="text-lg font-semibold text-foreground"
            >
              Portfolio Content &amp; Summary
            </h2>
            <p className="text-sm text-muted-foreground">
              Live PostgreSQL counts and direct access to Phase 4 CMS modules.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {metricCards.map((card) => {
            const Icon = card.icon;
            const inner = (
              <div className="glass-panel flex h-full flex-col justify-between rounded-2xl p-5 transition-colors hover:border-[color:var(--cyan-accent)]/40">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                      {card.label}
                    </p>
                    <p className="mt-2 text-3xl font-bold tracking-tight text-foreground">
                      {card.value}
                    </p>
                  </div>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--cyan-accent)]/25 bg-[color:var(--cyan-accent)]/10 text-[color:var(--cyan-accent)]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/50 pt-3 text-xs text-muted-foreground">
                  <span>{card.detail}</span>
                  {card.href && (
                    <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[color:var(--cyan-accent)]">
                      Manage →
                    </span>
                  )}
                </div>
              </div>
            );

            return card.href ? (
              <Link key={card.label} href={card.href} className="block focus-visible:outline-2 focus-visible:outline-ring rounded-2xl">
                {inner}
              </Link>
            ) : (
              <div key={card.label}>{inner}</div>
            );
          })}
        </div>
      </section>

      {/* Phase 5 Status Note */}
      <section className="glass-panel rounded-2xl p-6">
        <div className="flex items-start gap-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-[color:var(--cyan-accent)]">
            <Layers className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Full Portfolio CMS Active (Phases 4 &amp; 5)
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Manage Projects, Skills, Education, Experience, Profile &amp; About, Homepage
              sections, Social Links, Resume, and Cloudinary Media Library directly from
              PostgreSQL with targeted public cache invalidation. Contact Inbox and SEO
              settings editors remain scheduled for Phase 6.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
