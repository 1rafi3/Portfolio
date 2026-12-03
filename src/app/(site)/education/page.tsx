import { getEducationsData, getProfileSettingsData } from "@/db/queries";
import { EducationSection } from "@/components/sections/EducationSection";
import { createPageMetadata } from "@/lib/site-metadata";

export async function generateMetadata() {
  const [profile, educations] = await Promise.all([
    getProfileSettingsData(),
    getEducationsData(),
  ]);
  const bsc =
    educations.find((entry) => entry.degree.toLowerCase().includes("bsc")) ??
    educations.find((entry) => Boolean(entry.cgpa)) ??
    educations[educations.length - 1];
  const institution = bsc?.institution ?? "Sylhet Metropolitan University";
  const degree = bsc?.degree ?? "BSc in Computer Science & Engineering";
  const cgpaValue = bsc?.cgpa ?? "3.92";

  return createPageMetadata(profile, {
    title: "Education",
    pathname: "/education",
    description: `Academic background of ${profile.hero.name} — currently pursuing ${degree} at ${institution} with a CGPA of ${cgpaValue}.`,
    openGraphTitle: `Education — ${profile.seo.openGraph.title}`,
    openGraphDescription: `Academic background including BSc in CSE at ${institution} with CGPA ${cgpaValue}.`,
  });
}

export default async function EducationPage() {
  const education = await getEducationsData();
  return <EducationSection education={education} />;
}
