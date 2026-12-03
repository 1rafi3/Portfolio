import { getProfileSettingsData } from "@/db/queries";
import { createPageMetadata } from "@/lib/site-metadata";

interface IArticlePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: IArticlePageProps) {
  const [{ slug }, profile] = await Promise.all([params, getProfileSettingsData()]);
  const title = slug
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

  return createPageMetadata(profile, {
    title: title || "Article",
    pathname: `/blog/${encodeURIComponent(slug)}`,
  });
}

export default async function ArticlePage({ params }: IArticlePageProps) {
  const { slug } = await params;
  return (
    <main className="container mx-auto px-4 py-16 text-center">
      <h1 className="text-3xl font-bold">Article: {slug}</h1>
    </main>
  );
}
