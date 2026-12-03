import { getAdminGlobalSiteSettingsPageData } from "@/db/cms-queries";
import { GlobalSiteSettingsManager } from "@/components/admin/settings/GlobalSiteSettingsManager";

export const dynamic = "force-dynamic";

export default async function AdminGlobalSiteSettingsPage() {
  const { settings, mediaAssets, cloudinaryConfigured } =
    await getAdminGlobalSiteSettingsPageData();
  return (
    <GlobalSiteSettingsManager
      initialSettings={settings}
      initialMediaAssets={mediaAssets}
      cloudinaryConfigured={cloudinaryConfigured}
    />
  );
}
