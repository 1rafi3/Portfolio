import type { MetadataRoute } from "next";

import { getProfileSettingsData, getPublishedProjectSlugsData } from "@/db/queries";

const staticRoutes = [
  "/",
  "/about",
  "/projects",
  "/skills",
  "/education",
  "/experience",
  "/resume",
  "/contact",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ site }, projectSlugs] = await Promise.all([
    getProfileSettingsData(),
    getPublishedProjectSlugsData(),
  ]);

  const baseUrl = site.url.replace(/\/+$/, "");

  const staticEntries: MetadataRoute.Sitemap = staticRoutes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: route === "/" ? "weekly" : "monthly",
    priority: route === "/" ? 1 : 0.8,
  }));

  const projectEntries: MetadataRoute.Sitemap = projectSlugs.map((slug) => ({
    url: `${baseUrl}/projects/${slug}`,
    lastModified: new Date(),
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  return [...staticEntries, ...projectEntries];
}
