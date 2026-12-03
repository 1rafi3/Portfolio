import { getAdminContactInboxData } from "@/db/cms-queries";
import { ContactInboxManager } from "@/components/admin/contact/ContactInboxManager";

export const dynamic = "force-dynamic";

interface IContactInboxPageProps {
  searchParams: Promise<{
    q?: string;
    status?: string;
    page?: string;
    deleted?: string;
  }>;
}

export default async function AdminContactInboxPage({ searchParams }: IContactInboxPageProps) {
  const search = await searchParams;
  const data = await getAdminContactInboxData({
    q: search.q,
    status: search.status === "all" ? "all" : search.status,
    page: search.page,
  });

  return <ContactInboxManager data={data} showDeletedNotice={search.deleted === "1"} />;
}
