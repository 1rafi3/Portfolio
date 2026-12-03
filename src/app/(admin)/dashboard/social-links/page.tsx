import { getAdminSocialLinksData } from "@/db/cms-queries";
import { SocialLinksManager } from "@/components/admin/social-links/SocialLinksManager";

export const dynamic = "force-dynamic";

export default async function AdminSocialLinksPage() {
  const links = await getAdminSocialLinksData();
  return <SocialLinksManager initialLinks={links} />;
}
