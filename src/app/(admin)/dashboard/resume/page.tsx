import { getAdminMediaPickerData, getAdminResumePageData } from "@/db/cms-queries";
import { ResumeManager } from "@/components/admin/resume/ResumeManager";

export const dynamic = "force-dynamic";

export default async function AdminResumePage() {
  const [resumeData, picker] = await Promise.all([
    getAdminResumePageData(),
    getAdminMediaPickerData("raw"),
  ]);

  return (
    <ResumeManager
      initialResume={resumeData.resume}
      initialResumeAssets={resumeData.resumeMediaAssets}
      pickerAssets={picker.assets}
      cloudinaryConfigured={resumeData.cloudinaryConfigured}
    />
  );
}
