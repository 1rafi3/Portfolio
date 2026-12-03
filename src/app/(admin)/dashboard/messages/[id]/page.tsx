import { notFound } from "next/navigation";

import { ContactMessageDetail } from "@/components/admin/contact/ContactMessageDetail";
import { getAdminContactMessageData } from "@/db/cms-queries";

export const dynamic = "force-dynamic";

interface IContactMessagePageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminContactMessagePage({ params }: IContactMessagePageProps) {
  const { id } = await params;
  const parsedId = Number(id);
  if (!Number.isSafeInteger(parsedId) || parsedId <= 0) notFound();

  const message = await getAdminContactMessageData(parsedId);
  if (!message) notFound();

  return <ContactMessageDetail message={message} />;
}
