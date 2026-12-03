import { getProfileSettingsData, getSkillCategoriesData } from "@/db/queries";
import { SkillsSection } from "@/components/sections/SkillsSection";
import { createPageMetadata } from "@/lib/site-metadata";

export async function generateMetadata() {
  const profile = await getProfileSettingsData();
  return createPageMetadata(profile, {
    title: "Skills",
    pathname: "/skills",
    description: `Explore the technical skills and technologies of ${profile.hero.name} — including Next.js, React, JavaScript, C, C++, Python, Git, and more.`,
    openGraphTitle: `Skills — ${profile.seo.openGraph.title}`,
    openGraphDescription:
      "Technical skills and technologies including Next.js, React, JavaScript, C, C++, and more.",
  });
}

export default async function SkillsPage() {
  const categories = await getSkillCategoriesData();
  return <SkillsSection categories={categories} />;
}
