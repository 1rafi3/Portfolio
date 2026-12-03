import { getAdminProjectsListData } from "@/db/cms-queries";
import { ProjectsManager } from "@/components/admin/projects/ProjectsManager";

export const dynamic = "force-dynamic";

interface IProjectsPageProps {
  searchParams: Promise<{
    q?: string;
    filter?: string;
    sort?: string;
    page?: string;
  }>;
}

export default async function AdminProjectsPage({ searchParams }: IProjectsPageProps) {
  const sp = await searchParams;
  const search = sp.q?.trim() ?? "";
  const filter =
    sp.filter === "published" || sp.filter === "draft" || sp.filter === "featured"
      ? sp.filter
      : "all";
  const sort =
    sp.sort === "updated" || sp.sort === "title" ? sp.sort : "order";
  const page = Math.max(1, Number(sp.page) || 1);

  const data = await getAdminProjectsListData({
    search,
    filter,
    sort,
    page,
    pageSize: 12,
  });

  return (
    <ProjectsManager
      data={data}
      initialQuery={{
        search,
        filter,
        sort,
      }}
    />
  );
}
