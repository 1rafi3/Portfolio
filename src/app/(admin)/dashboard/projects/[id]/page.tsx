import { notFound } from "next/navigation";

import { getAdminMediaPickerData, getAdminProjectEditData } from "@/db/cms-queries";
import { ProjectEditorForm } from "@/components/admin/projects/ProjectEditorForm";

export const dynamic = "force-dynamic";

interface IEditProjectPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminEditProjectPage({ params }: IEditProjectPageProps) {
  const { id } = await params;
  const parsedId = Number(id);
  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    notFound();
  }

  const [record, picker] = await Promise.all([
    getAdminProjectEditData(parsedId),
    getAdminMediaPickerData("image"),
  ]);
  if (!record) {
    notFound();
  }

  return (
    <ProjectEditorForm
      mode="edit"
      initialProject={record.project}
      linkedMediaAssets={record.linkedMediaAssets}
      mediaLibraryAssets={picker.assets}
      cloudinaryConfigured={picker.cloudinaryConfigured}
    />
  );
}
