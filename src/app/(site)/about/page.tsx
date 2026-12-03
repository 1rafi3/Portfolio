import { getAboutContentData, getProfileSettingsData } from "@/db/queries";
import { AboutSection } from "@/components/sections/AboutSection";
import { createPageMetadata } from "@/lib/site-metadata";

export async function generateMetadata() {
  const profile = await getProfileSettingsData();
  return createPageMetadata(profile, {
    title: "About",
    pathname: "/about",
    description: `Learn more about ${profile.hero.name} — a Computer Science student and aspiring full-stack developer passionate about AI, web development, and building modern applications.`,
    openGraphTitle: `About — ${profile.seo.openGraph.title}`,
    openGraphDescription: `Learn more about ${profile.hero.name} — a Computer Science student and aspiring full-stack developer.`,
  });
}

export default async function AboutPage() {
  const about = await getAboutContentData();
  return <AboutSection about={about} />;
}
