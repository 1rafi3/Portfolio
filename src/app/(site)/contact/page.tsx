import { getProfileSettingsData, getSocialLinksData } from "@/db/queries";
import { ContactSection } from "@/components/sections/ContactSection";
import { createPageMetadata } from "@/lib/site-metadata";

export async function generateMetadata() {
  const profile = await getProfileSettingsData();
  return createPageMetadata(profile, {
    title: "Contact",
    pathname: "/contact",
    description: `Get in touch with ${profile.hero.name} — send a message via the contact form or connect on LinkedIn and GitHub.`,
    openGraphTitle: `Contact — ${profile.seo.openGraph.title}`,
    openGraphDescription: `Get in touch with ${profile.hero.name} via email, LinkedIn, or GitHub.`,
  });
}

export default async function ContactPage() {
  const [profile, socialLinks] = await Promise.all([
    getProfileSettingsData(),
    getSocialLinksData(),
  ]);
  const activeSocialLinks = socialLinks.filter((link) => link.active !== false);
  return <ContactSection contact={profile.contact} socialLinks={activeSocialLinks} />;
}
