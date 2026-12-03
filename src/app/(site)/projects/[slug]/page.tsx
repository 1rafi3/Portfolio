import { notFound } from "next/navigation";

import {
  getProfileSettingsData,
  getProjectBySlugData,
  getPublishedProjectSlugsData,
} from "@/db/queries";
import { ProjectDetailSection } from "@/components/sections/ProjectDetailSection";
import { createPageMetadata } from "@/lib/site-metadata";

interface IProjectPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  const slugs = await getPublishedProjectSlugsData();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: IProjectPageProps) {
  const { slug } = await params;
  const [project, profile] = await Promise.all([
    getProjectBySlugData(slug),
    getProfileSettingsData(),
  ]);

  if (!project) return {};

  return createPageMetadata(profile, {
    title: project.title,
    pathname: `/projects/${encodeURIComponent(project.slug)}`,
    description: project.shortDescription,
    openGraphTitle: `${project.title} — ${profile.seo.openGraph.title}`,
    openGraphDescription: project.shortDescription,
  });
}

export default async function ProjectDetailPage({
  params,
}: IProjectPageProps) {
  const { slug } = await params;
  const project = await getProjectBySlugData(slug);

  if (!project) {
    notFound();
  }

  return <ProjectDetailSection project={project} />;
}
