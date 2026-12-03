import { getProfileSettingsData, getResumeData } from "@/db/queries";
import { ResumeSection } from "@/components/sections/ResumeSection";
import { createPageMetadata } from "@/lib/site-metadata";

export async function generateMetadata() {
  const profile = await getProfileSettingsData();
  return createPageMetadata(profile, {
    title: "Resume",
    pathname: "/resume",
    description: `Download the professional resume of ${profile.hero.name} — full-stack developer and Computer Science student.`,
    openGraphTitle: `Resume — ${profile.seo.openGraph.title}`,
    openGraphDescription: `Download the professional resume of ${profile.hero.name}.`,
  });
}

export default async function ResumePage() {
  const resume = await getResumeData();
  return <ResumeSection resume={resume} />;
}
