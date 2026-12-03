import { getAdminSkillsData } from "@/db/cms-queries";
import { SkillsManager } from "@/components/admin/skills/SkillsManager";

export const dynamic = "force-dynamic";

export default async function AdminSkillsPage() {
  const categories = await getAdminSkillsData();
  return <SkillsManager initialCategories={categories} />;
}
