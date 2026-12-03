import { getAdminMediaPickerData, getAdminProfileAboutData } from "@/db/cms-queries";
import { ProfileAboutEditor } from "@/components/admin/profile/ProfileAboutEditor";

export const dynamic = "force-dynamic";

export default async function AdminProfilePage() {
  const [data, picker] = await Promise.all([
    getAdminProfileAboutData(),
    getAdminMediaPickerData("image"),
  ]);

  return (
    <ProfileAboutEditor
      initialData={data}
      mediaLibraryAssets={picker.assets}
      cloudinaryConfigured={picker.cloudinaryConfigured}
    />
  );
}
