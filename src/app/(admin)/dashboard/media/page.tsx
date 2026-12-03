import type { MediaEntityType, MediaResourceType } from "@/db/schema";
import { getAdminMediaLibraryData } from "@/db/cms-queries";
import { MediaLibraryManager } from "@/components/admin/media/MediaLibraryManager";

export const dynamic = "force-dynamic";

interface IMediaPageProps {
  searchParams: Promise<{
    q?: string;
    resourceType?: string;
    entityType?: string;
    project?: string;
    unref?: string;
    page?: string;
  }>;
}

export default async function AdminMediaPage({ searchParams }: IMediaPageProps) {
  const sp = await searchParams;
  const search = sp.q?.trim() ?? "";
  const resourceType: "all" | MediaResourceType =
    sp.resourceType === "image" || sp.resourceType === "raw" || sp.resourceType === "video"
      ? sp.resourceType
      : "all";
  const entityType: "all" | MediaEntityType | "unassigned" =
    sp.entityType === "project" ||
    sp.entityType === "profile" ||
    sp.entityType === "resume" ||
    sp.entityType === "unassigned"
      ? sp.entityType
      : "all";
  const projectSlug = sp.project?.trim() ?? "";
  const unreferencedOnly = sp.unref === "1" || sp.unref === "true";
  const page = Math.max(1, Number(sp.page) || 1);

  const data = await getAdminMediaLibraryData({
    search,
    resourceType,
    entityType,
    projectSlug,
    unreferencedOnly,
    page,
    pageSize: 24,
  });

  return (
    <MediaLibraryManager
      data={data}
      initialQuery={{
        search,
        resourceType,
        entityType,
        projectSlug,
        unreferencedOnly,
      }}
    />
  );
}
