import { getProfileSettingsData, getPublishedProjectsData } from "@/db/queries";
import { ProjectsSection } from "@/components/sections/ProjectsSection";
import { createPageMetadata } from "@/lib/site-metadata";

const DEFAULT_SHOWCASE_SLUGS = new Set([
  "rentnest",
  "intellistudy-ai",
  "a09-client",
]);

function formatTitleList(titles: string[]): string {
  if (titles.length === 0) return "";
  if (titles.length === 1) return titles[0];
  if (titles.length === 2) return `${titles[0]} and ${titles[1]}`;
  return `${titles.slice(0, -1).join(", ")}, and ${titles[titles.length - 1]}`;
}

export async function generateMetadata() {
  const [profile, projects] = await Promise.all([
    getProfileSettingsData(),
    getPublishedProjectsData(),
  ]);
  const highlighted = projects.filter((p) => DEFAULT_SHOWCASE_SLUGS.has(p.slug));
  const selectedProjects =
    highlighted.length === 3 && projects.length <= 4
      ? highlighted
      : projects.slice(0, 3);
  const projectNames = formatTitleList(selectedProjects.map((p) => p.title));

  return createPageMetadata(profile, {
    title: "Projects",
    pathname: "/projects",
    description: `Explore the projects built by ${profile.hero.name}${projectNames ? ` — including ${projectNames}` : ""}. Built with Next.js, React, and modern web technologies.`,
    openGraphTitle: `Projects — ${profile.seo.openGraph.title}`,
    openGraphDescription: projectNames
      ? `Portfolio projects including ${projectNames}.`
      : "Full-stack portfolio projects.",
  });
}

export default async function ProjectsPage() {
  const projects = await getPublishedProjectsData();
  return <ProjectsSection projects={projects} />;
}
