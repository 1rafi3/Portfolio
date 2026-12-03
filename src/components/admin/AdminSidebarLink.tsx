"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn, isActiveRoute } from "@/lib/utils";

interface IAdminSidebarLinkProps {
  href: string;
  label: string;
  icon: React.ReactNode;
  exact?: boolean;
  onNavigate?: () => void;
}

export function AdminSidebarLink({
  href,
  label,
  icon,
  exact = false,
  onNavigate,
}: IAdminSidebarLinkProps) {
  const pathname = usePathname();
  const active = exact ? pathname === href : isActiveRoute(pathname, href);

  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
        active
          ? "border border-[color:var(--cyan-accent)]/35 bg-[color:var(--cyan-accent)]/12 font-semibold text-[color:var(--cyan-accent)]"
          : "border border-transparent text-muted-foreground hover:bg-muted/50 hover:text-foreground",
      )}
    >
      <span className="flex items-center gap-2.5">
        {icon}
        <span>{label}</span>
      </span>
      {active && <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--cyan-accent)]" />}
    </Link>
  );
}
