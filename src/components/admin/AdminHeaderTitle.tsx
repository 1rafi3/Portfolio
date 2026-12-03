"use client";

import { usePathname } from "next/navigation";

const ROUTE_TITLES: Array<{ prefix: string; title: string; label: string }> = [
  { prefix: "/dashboard/projects/new", title: "New Project", label: "Projects CMS" },
  { prefix: "/dashboard/projects/", title: "Edit Project", label: "Projects CMS" },
  { prefix: "/dashboard/projects", title: "Projects", label: "Content Management" },
  { prefix: "/dashboard/skills", title: "Skills & Categories", label: "Content Management" },
  { prefix: "/dashboard/education", title: "Education", label: "Content Management" },
  { prefix: "/dashboard/experience", title: "Experience", label: "Content Management" },
  { prefix: "/dashboard/profile", title: "Profile & About", label: "Identity & Narrative" },
  { prefix: "/dashboard/homepage", title: "Homepage Sections", label: "Site Sections" },
  { prefix: "/dashboard/social-links", title: "Social Links", label: "Public Profiles" },
  { prefix: "/dashboard/resume", title: "Resume Management", label: "Curriculum Vitae" },
  { prefix: "/dashboard/media", title: "Media Library", label: "Cloudinary & Assets" },
];

export function AdminHeaderTitle() {
  const pathname = usePathname();
  const match = ROUTE_TITLES.find((entry) => pathname.startsWith(entry.prefix));

  return (
    <div>
      <p className="text-xs font-mono uppercase tracking-wider text-[color:var(--cyan-accent)]">
        {match?.label ?? "Private Workspace"}
      </p>
      <h2 className="text-base font-bold text-foreground sm:text-lg">
        {match?.title ?? "Dashboard Overview"}
      </h2>
    </div>
  );
}
