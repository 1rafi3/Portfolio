import { getProfileSettingsData } from "@/db/queries";
import { createPageMetadata } from "@/lib/site-metadata";

export async function generateMetadata() {
  const profile = await getProfileSettingsData();
  return createPageMetadata(profile, {
    title: "Certificates",
    pathname: "/certificates",
    description: `Certificates and professional achievements of ${profile.hero.name}.`,
  });
}

export default function CertificatesPage() {
  return (
    <main className="container mx-auto px-4 py-16 text-center">
      <h1 className="text-3xl font-bold">Certificates</h1>
    </main>
  );
}
