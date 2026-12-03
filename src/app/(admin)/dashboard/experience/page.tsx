import { getAdminExperiencesData } from "@/db/cms-queries";
import { ExperienceManager } from "@/components/admin/experience/ExperienceManager";

export const dynamic = "force-dynamic";

export default async function AdminExperiencePage() {
  const items = await getAdminExperiencesData();
  return <ExperienceManager initialItems={items} />;
}
