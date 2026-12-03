import { getAdminMediaPickerData } from "@/db/cms-queries";
import { ProjectEditorForm } from "@/components/admin/projects/ProjectEditorForm";

export const dynamic = "force-dynamic";

export default async function AdminNewProjectPage() {
  const picker = await getAdminMediaPickerData("image");
  return (
    <ProjectEditorForm
      mode="create"
      mediaLibraryAssets={picker.assets}
      cloudinaryConfigured={picker.cloudinaryConfigured}
    />
  );
}
