import { getAdminHomepageItemsData } from "@/db/cms-queries";
import { HomepageManager } from "@/components/admin/homepage/HomepageManager";

export const dynamic = "force-dynamic";

export default async function AdminHomepagePage() {
  const items = await getAdminHomepageItemsData();
  return <HomepageManager initialItems={items} />;
}
