import {
  getEducationsData,
  getHomepageSectionsData,
  getProblemSolvingData,
  getProfileSettingsData,
  getPublishedProjectsData,
  getSkillCategoriesData,
  getSocialLinksData,
} from "@/db/queries";
import { HeroSection } from "@/components/sections/HeroSection";
import { FeaturedProjectsSection } from "@/components/sections/FeaturedProjectsSection";
import { FeaturedSkillsSection } from "@/components/sections/FeaturedSkillsSection";
import { WhyWorkWithMeSection } from "@/components/sections/WhyWorkWithMeSection";
import { DevelopmentPhilosophySection } from "@/components/sections/DevelopmentPhilosophySection";
import { CurrentLearningSection } from "@/components/sections/CurrentLearningSection";
import { ProblemSolvingSection } from "@/components/sections/ProblemSolvingSection";
import { GitHubActivitySection } from "@/components/sections/GitHubActivitySection";
import { CTASection } from "@/components/sections/CTASection";

export default async function HomePage() {
  const [
    profile,
    socialLinks,
    projects,
    categories,
    homepage,
    problemSolving,
    educations,
  ] = await Promise.all([
    getProfileSettingsData(),
    getSocialLinksData(),
    getPublishedProjectsData({ featuredOnly: true }),
    getSkillCategoriesData(),
    getHomepageSectionsData(),
    getProblemSolvingData(),
    getEducationsData(),
  ]);

  const universityEducation =
    educations.find((entry) => entry.degree.toLowerCase().includes("bsc")) ??
    educations.find((entry) => Boolean(entry.cgpa)) ??
    educations[educations.length - 1];
  const institutionName =
    universityEducation?.institution ?? "Metropolitan University";
  const cgpa = universityEducation?.cgpa ?? "3.92";
  const activeSocialLinks = socialLinks.filter((link) => link.active !== false);
  const githubUrl =
    activeSocialLinks.find(
      (link) => link.platform.toLowerCase() === "github",
    )?.url ?? profile.contact.github;

  return (
    <>
      <HeroSection
        hero={profile.hero}
        socialLinks={activeSocialLinks}
        institutionName={institutionName}
        cgpa={cgpa}
      />
      <FeaturedProjectsSection projects={projects} />
      <FeaturedSkillsSection categories={categories} />
      <WhyWorkWithMeSection items={homepage.whyWorkWithMe} />
      <DevelopmentPhilosophySection items={homepage.developmentPhilosophy} />
      <CurrentLearningSection items={homepage.currentLearning} />
      <ProblemSolvingSection data={problemSolving} />
      <GitHubActivitySection githubUrl={githubUrl} />
      <CTASection />
    </>
  );
}
