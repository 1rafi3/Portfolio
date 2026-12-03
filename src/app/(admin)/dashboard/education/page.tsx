import { getAdminEducationsData } from "@/db/cms-queries";
import { EducationManager } from "@/components/admin/education/EducationManager";

export const dynamic = "force-dynamic";

export default async function AdminEducationPage() {
  const items = await getAdminEducationsData();
  return <EducationManager initialItems={items} />;
}
