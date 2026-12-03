"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Image as ImageIcon, Save } from "lucide-react";

import { StringListInput } from "@/components/admin/StringListInput";
import { MediaPickerDialog } from "@/components/admin/media/MediaPickerDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { updateGlobalSiteSettingsAction } from "@/lib/cms/actions";
import type { IAdminMediaAssetRecord } from "@/lib/cms/media-service";
import type { IGlobalSiteSettings } from "@/lib/cms/site-settings-service";

interface IGlobalSiteSettingsManagerProps {
  initialSettings: IGlobalSiteSettings;
  initialMediaAssets: IAdminMediaAssetRecord[];
  cloudinaryConfigured: boolean;
}

type TGlobalSettingsField = keyof IGlobalSiteSettings;

export function GlobalSiteSettingsManager({
  initialSettings,
  initialMediaAssets,
  cloudinaryConfigured,
}: IGlobalSiteSettingsManagerProps) {
  const router = useRouter();
  const [settings, setSettings] = useState(initialSettings);
  const [mediaAssets, setMediaAssets] = useState(initialMediaAssets);
  const [isMediaPickerOpen, setIsMediaPickerOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
    fieldErrors?: Record<string, string[]>;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  function setField<K extends TGlobalSettingsField>(key: K, value: IGlobalSiteSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const result = await updateGlobalSiteSettingsAction(settings);
      if (!result.ok) {
        setFeedback({
          type: "error",
          message: result.message,
          fieldErrors: result.fieldErrors,
        });
        return;
      }
      setSettings(result.data);
      setFeedback({ type: "success", message: result.message });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-mono uppercase tracking-wider text-[color:var(--cyan-accent)]">
          Portfolio CMS
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          SEO & Global Settings
        </h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Manage site identity and default search and social-sharing metadata. Profile, social
          links, resume, and About content remain managed in their existing sections.
        </p>
      </header>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          <p>{feedback.message}</p>
          {feedback.fieldErrors && (
            <ul className="mt-2 list-inside list-disc space-y-1">
              {Object.entries(feedback.fieldErrors).flatMap(([field, messages]) =>
                messages.map((message, index) => (
                  <li key={`${field}-${index}`}>
                    {field}: {message}
                  </li>
                )),
              )}
            </ul>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="glass-panel space-y-5 rounded-2xl p-5 sm:p-7">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Site identity</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Used for the site title template and canonical URL base.
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            <label className="space-y-2 text-sm font-medium text-foreground" htmlFor="site-name">
              Site name
              <Input
                id="site-name"
                value={settings.siteName}
                onChange={(event) => setField("siteName", event.target.value)}
                maxLength={80}
                required
              />
            </label>
            <label className="space-y-2 text-sm font-medium text-foreground" htmlFor="site-url">
              Canonical/base site URL (HTTPS origin)
              <Input
                id="site-url"
                type="url"
                value={settings.siteUrl}
                onChange={(event) => setField("siteUrl", event.target.value)}
                maxLength={2048}
                placeholder="https://example.com"
                required
              />
            </label>
          </div>
        </section>

        <section className="glass-panel space-y-5 rounded-2xl p-5 sm:p-7">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Search engine metadata</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Applied site-wide unless a public page supplies its own title or description.
            </p>
          </div>
          <label
            className="block space-y-2 text-sm font-medium text-foreground"
            htmlFor="seo-title"
          >
            Global site title / default SEO title
            <Input
              id="seo-title"
              value={settings.seoTitle}
              onChange={(event) => setField("seoTitle", event.target.value)}
              maxLength={70}
              required
            />
          </label>
          <label
            className="block space-y-2 text-sm font-medium text-foreground"
            htmlFor="seo-description"
          >
            Global site description / default SEO description
            <Textarea
              id="seo-description"
              value={settings.seoDescription}
              onChange={(event) => setField("seoDescription", event.target.value)}
              maxLength={300}
              required
            />
          </label>
          <StringListInput
            id="seo-keywords"
            label="SEO keywords"
            items={settings.seoKeywords}
            onChange={(next) => setField("seoKeywords", next)}
            maxItems={20}
            placeholder="Add a keyword"
            displayMode="tags"
          />
        </section>

        <section className="glass-panel space-y-5 rounded-2xl p-5 sm:p-7">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Default social sharing metadata
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Used for Open Graph and Twitter cards when a page has no page-specific values.
            </p>
          </div>
          <label className="block space-y-2 text-sm font-medium text-foreground" htmlFor="og-title">
            Default Open Graph title
            <Input
              id="og-title"
              value={settings.ogTitle}
              onChange={(event) => setField("ogTitle", event.target.value)}
              maxLength={95}
              required
            />
          </label>
          <label
            className="block space-y-2 text-sm font-medium text-foreground"
            htmlFor="og-description"
          >
            Default Open Graph description
            <Textarea
              id="og-description"
              value={settings.ogDescription}
              onChange={(event) => setField("ogDescription", event.target.value)}
              maxLength={300}
              required
            />
          </label>
          <div className="space-y-2">
            <label
              className="block space-y-2 text-sm font-medium text-foreground"
              htmlFor="og-image"
            >
              Default Open Graph image URL (optional, HTTPS)
              <Input
                id="og-image"
                type="url"
                value={settings.ogImageUrl ?? ""}
                onChange={(event) => setField("ogImageUrl", event.target.value)}
                maxLength={2048}
                placeholder="https://example.com/social-image.png"
              />
            </label>
            <Button type="button" variant="outline" onClick={() => setIsMediaPickerOpen(true)}>
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
              Choose from Media Library
            </Button>
            {settings.ogImageUrl && (
              <div className="overflow-hidden rounded-xl border border-border/70">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={settings.ogImageUrl}
                  alt="Default social sharing image preview"
                  className="max-h-56 w-full object-contain"
                />
              </div>
            )}
          </div>
        </section>

        <section className="glass-panel space-y-4 rounded-2xl p-5 sm:p-7">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Crawler visibility</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              These settings control generated robots metadata and the public sitemap.
            </p>
          </div>
          {(
            [
              ["robotsIndex", "Allow pages to be indexed"],
              ["robotsFollow", "Allow search engines to follow links"],
              ["robotsSitemap", "Include public routes in sitemap"],
            ] as const
          ).map(([field, label]) => (
            <label key={field} className="flex items-start gap-3 text-sm text-foreground">
              <input
                type="checkbox"
                checked={settings[field]}
                onChange={(event) => setField(field, event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border accent-[color:var(--cyan-accent)]"
              />
              <span>{label}</span>
            </label>
          ))}
        </section>

        <div className="flex justify-end">
          <Button type="submit" disabled={isPending}>
            {isPending ? (
              <>
                <span className="sr-only">Saving</span>
                <Save className="h-4 w-4 animate-pulse" aria-hidden="true" />
                Saving settings…
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Save settings
              </>
            )}
          </Button>
        </div>
      </form>

      <MediaPickerDialog
        open={isMediaPickerOpen}
        title="Select Open Graph Image"
        resourceType="image"
        assets={mediaAssets}
        cloudinaryConfigured={cloudinaryConfigured}
        defaultEntityType="profile"
        defaultEntitySlug="global-og-image"
        onSelect={(asset) => setField("ogImageUrl", asset.secureUrl)}
        onAssetUploaded={(asset) =>
          setMediaAssets((current) => [asset, ...current.filter((item) => item.id !== asset.id)])
        }
        onClose={() => setIsMediaPickerOpen(false)}
      />
    </div>
  );
}
