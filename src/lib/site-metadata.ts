import type { Metadata } from "next";

import type { IProfileSettingsView } from "@/db/repository";

interface IPageMetadataOptions {
  title?: string;
  description?: string;
  pathname?: string;
  openGraphTitle?: string;
  openGraphDescription?: string;
}

function getDefaultSocialImage(profile: IProfileSettingsView): string | undefined {
  return profile.seo.openGraph.image ?? profile.hero.professionalPhoto?.src;
}

function getSocialImages(
  profile: IProfileSettingsView,
): NonNullable<Metadata["openGraph"]>["images"] {
  const image = getDefaultSocialImage(profile);
  return image ? [{ url: image, alt: profile.site.name }] : undefined;
}

export function createRootMetadata(profile: IProfileSettingsView): Metadata {
  const title = profile.seo.title || `${profile.site.name} — Full-Stack Developer`;
  const description = profile.seo.description || profile.site.description;
  const images = getSocialImages(profile);

  return {
    metadataBase: new URL(profile.site.url),
    title: {
      default: title,
      template: `%s — ${profile.site.name}`,
    },
    description,
    keywords: profile.seo.keywords,
    alternates: { canonical: "/" },
    openGraph: {
      title: profile.seo.openGraph.title || title,
      description: profile.seo.openGraph.description || description,
      type: profile.seo.openGraph.type,
      locale: profile.seo.openGraph.locale,
      siteName: profile.site.name,
      images,
    },
    twitter: {
      card: profile.seo.twitter.card,
      title: profile.seo.openGraph.title || title,
      description: profile.seo.openGraph.description || description,
      images,
    },
    robots: {
      index: profile.seo.robots.index,
      follow: profile.seo.robots.follow,
    },
  };
}

export function createPageMetadata(
  profile: IProfileSettingsView,
  options: IPageMetadataOptions,
): Metadata {
  const title = options.title?.trim() || profile.seo.title;
  const description =
    options.description?.trim() || profile.seo.description || profile.site.description;
  const images = getSocialImages(profile);

  return {
    metadataBase: new URL(profile.site.url),
    title,
    description,
    keywords: profile.seo.keywords,
    alternates: options.pathname ? { canonical: options.pathname } : { canonical: "/" },
    openGraph: {
      title: options.openGraphTitle?.trim() || `${title} — ${profile.seo.openGraph.title}`,
      description:
        options.openGraphDescription?.trim() || profile.seo.openGraph.description || description,
      type: profile.seo.openGraph.type,
      locale: profile.seo.openGraph.locale,
      siteName: profile.site.name,
      images,
    },
    twitter: {
      card: profile.seo.twitter.card,
      title: options.openGraphTitle?.trim() || title,
      description:
        options.openGraphDescription?.trim() || profile.seo.openGraph.description || description,
      images,
    },
    robots: {
      index: profile.seo.robots.index,
      follow: profile.seo.robots.follow,
    },
  };
}
