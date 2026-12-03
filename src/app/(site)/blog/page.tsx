import { getProfileSettingsData } from "@/db/queries";
import { createPageMetadata } from "@/lib/site-metadata";

export async function generateMetadata() {
  const profile = await getProfileSettingsData();
  return createPageMetadata(profile, {
    title: "Blog",
    pathname: "/blog",
    description: "Articles and notes on software engineering, web development, and technology.",
  });
}

export default function BlogPage() {
  return (
    <main className="container mx-auto px-4 py-16 text-center">
      <h1 className="text-3xl font-bold">Blog</h1>
      <p className="mt-2 text-slate-400">Articles coming soon.</p>
    </main>
  );
}
