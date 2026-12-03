import { getExperiencesData, getProfileSettingsData } from "@/db/queries";
import { ExperienceSection } from "@/components/sections/ExperienceSection";
import { createPageMetadata } from "@/lib/site-metadata";

export async function generateMetadata() {
  const profile = await getProfileSettingsData();
  return createPageMetadata(profile, {
    title: "Experience",
    pathname: "/experience",
    description: `Professional experience of ${profile.hero.name} — full-stack developer skilled in Next.js, React, and modern web technologies.`,
    openGraphTitle: `Experience — ${profile.seo.openGraph.title}`,
    openGraphDescription: `Professional experience and work history of ${profile.hero.name}.`,
  });
}

export default async function ExperiencePage() {
  const experiences = await getExperiencesData();
  return <ExperienceSection experiences={experiences} />;
}
