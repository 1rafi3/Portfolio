import type { MetadataRoute } from "next";

import { getProfileSettingsData } from "@/db/queries";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const { site, seo } = await getProfileSettingsData();
  const baseUrl = site.url.replace(/\/+$/, "");

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/dashboard", "/login", "/api/"],
    },
    sitemap: seo.robots.sitemap ? `${baseUrl}/sitemap.xml` : undefined,
  };
}
