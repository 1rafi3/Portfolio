import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { SkipToContent } from "@/components/layout/SkipToContent";
import { PageTransition } from "@/components/layout/PageTransition";
import { BackToTop } from "@/components/layout/BackToTop";
import { getProfileSettingsData, getSocialLinksData } from "@/db/queries";

export default async function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [profile, socialLinks] = await Promise.all([
    getProfileSettingsData(),
    getSocialLinksData(),
  ]);
  const activeSocialLinks = socialLinks.filter((link) => link.active !== false);

  return (
    <>
      <SkipToContent />
      <Header
        brand={{
          shortName: profile.brand.shortName,
          initial: profile.brand.initial,
        }}
        hero={{
          name: profile.hero.name,
          professionalPhoto: profile.hero.professionalPhoto,
        }}
      />
      <main id="main-content" className="min-h-[calc(100vh-4rem)]">
        <PageTransition>{children}</PageTransition>
      </main>
      <Footer
        brand={{
          shortName: profile.brand.shortName,
          initial: profile.brand.initial,
          tagline: profile.brand.tagline,
        }}
        footer={profile.footer}
        socialLinks={activeSocialLinks}
      />
      <BackToTop />
    </>
  );
}
