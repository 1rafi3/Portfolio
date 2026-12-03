"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, CheckCircle2, Image as ImageIcon, Loader2, Plus, Save, Trash2 } from "lucide-react";

import type { IMediaAssetJson } from "@/db/schema";
import { createProjectAction, updateProjectAction } from "@/lib/cms/actions";
import type { IAdminMediaAssetRecord } from "@/lib/cms/media-service";
import type { IAdminProjectRecord, ILinkedMediaSummary } from "@/lib/cms/projects-service";
import { normalizeSlug, projectInputSchema } from "@/lib/cms/validators";
import type { ProjectStatus } from "@/types/project";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StringListInput } from "@/components/admin/StringListInput";
import { MediaPickerDialog } from "@/components/admin/media/MediaPickerDialog";

interface IProjectEditorFormProps {
  mode: "create" | "edit";
  initialProject?: IAdminProjectRecord;
  linkedMediaAssets?: ILinkedMediaSummary[];
  mediaLibraryAssets?: IAdminMediaAssetRecord[];
  cloudinaryConfigured?: boolean;
}

interface IMediaFormDraft {
  src: string;
  alt: string;
  width: string;
  height: string;
  publicId: string;
}

function toMediaDraft(asset: IMediaAssetJson | null | undefined): IMediaFormDraft {
  return {
    src: asset?.src ?? "",
    alt: asset?.alt ?? "",
    width: asset ? String(asset.width) : "1200",
    height: asset ? String(asset.height) : "675",
    publicId: asset?.publicId ?? "",
  };
}

function parseOptionalMedia(draft: IMediaFormDraft): IMediaAssetJson | null {
  const src = draft.src.trim();
  if (!src) return null;
  return {
    src,
    alt: draft.alt.trim(),
    width: Number(draft.width) || 1200,
    height: Number(draft.height) || 675,
    ...(draft.publicId.trim() ? { publicId: draft.publicId.trim() } : {}),
  };
}

export function ProjectEditorForm({
  mode,
  initialProject,
  linkedMediaAssets = [],
  mediaLibraryAssets = [],
  cloudinaryConfigured = false,
}: IProjectEditorFormProps) {
  const router = useRouter();
  const [slugLocked, setSlugLocked] = useState(mode === "edit");
  const [libraryAssets, setLibraryAssets] =
    useState<IAdminMediaAssetRecord[]>(mediaLibraryAssets);
  const [pickerTarget, setPickerTarget] = useState<
    "thumbnail" | "heroImage" | { galleryIndex: number } | null
  >(null);

  const [title, setTitle] = useState(initialProject?.title ?? "");
  const [slug, setSlug] = useState(initialProject?.slug ?? "");
  const [category, setCategory] = useState(initialProject?.category ?? "Full-Stack");
  const [status, setStatus] = useState<ProjectStatus>(initialProject?.status ?? "completed");
  const [role, setRole] = useState(initialProject?.role ?? "");
  const [sortOrder, setSortOrder] = useState(
    initialProject ? String(initialProject.sortOrder) : "",
  );
  const [published, setPublished] = useState(initialProject?.published ?? true);
  const [featured, setFeatured] = useState(initialProject?.featured ?? false);

  const [shortDescription, setShortDescription] = useState(
    initialProject?.shortDescription ?? "",
  );
  const [fullDescription, setFullDescription] = useState(
    initialProject?.fullDescription ?? "",
  );

  const [techStack, setTechStack] = useState<string[]>(initialProject?.techStack ?? []);
  const [features, setFeatures] = useState<string[]>(initialProject?.features ?? []);
  const [challenges, setChallenges] = useState<string[]>(initialProject?.challenges ?? []);
  const [solutions, setSolutions] = useState<string[]>(initialProject?.solutions ?? []);
  const [lessonsLearned, setLessonsLearned] = useState<string[]>(
    initialProject?.lessonsLearned ?? [],
  );
  const [futureImprovements, setFutureImprovements] = useState<string[]>(
    initialProject?.futureImprovements ?? [],
  );

  const [liveDemo, setLiveDemo] = useState(initialProject?.links.liveDemo ?? "");
  const [github, setGithub] = useState(initialProject?.links.github ?? "");
  const [caseStudy, setCaseStudy] = useState(initialProject?.links.caseStudy ?? "");
  const [docs, setDocs] = useState(initialProject?.links.docs ?? "");
  const [timelineStart, setTimelineStart] = useState(initialProject?.timelineStart ?? "");
  const [timelineEnd, setTimelineEnd] = useState(initialProject?.timelineEnd ?? "");

  const [thumbnail, setThumbnail] = useState<IMediaFormDraft>(() =>
    toMediaDraft(initialProject?.thumbnail),
  );
  const [heroImage, setHeroImage] = useState<IMediaFormDraft>(() =>
    toMediaDraft(initialProject?.heroImage),
  );
  const [gallery, setGallery] = useState<IMediaFormDraft[]>(() =>
    (initialProject?.gallery ?? []).map((item) => toMediaDraft(item)),
  );

  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    if (!slugLocked) {
      setSlug(normalizeSlug(nextTitle));
    }
  }

  function addGalleryItem() {
    if (gallery.length >= 12) return;
    setGallery((prev) => [
      ...prev,
      { src: "", alt: "", width: "1200", height: "675", publicId: "" },
    ]);
  }

  function updateGalleryItem(index: number, patch: Partial<IMediaFormDraft>) {
    setGallery((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  }

  function removeGalleryItem(index: number) {
    setGallery((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    setFeedback(null);
    setFieldErrors({});

    const payload = {
      title,
      slug,
      shortDescription,
      fullDescription,
      category,
      status,
      role: role.trim() || null,
      featured,
      published,
      ...(sortOrder.trim() !== "" ? { sortOrder: Number(sortOrder) } : {}),
      techStack,
      features,
      challenges,
      solutions,
      lessonsLearned,
      futureImprovements,
      links: {
        liveDemo: liveDemo.trim() || undefined,
        github: github.trim() || undefined,
        caseStudy: caseStudy.trim() || undefined,
        docs: docs.trim() || undefined,
      },
      timelineStart: timelineStart.trim() || null,
      timelineEnd: timelineEnd.trim() || null,
      thumbnail: parseOptionalMedia(thumbnail),
      heroImage: parseOptionalMedia(heroImage),
      gallery: gallery
        .map(parseOptionalMedia)
        .filter((item): item is IMediaAssetJson => item !== null),
    };

    const clientCheck = projectInputSchema.safeParse(payload);
    if (!clientCheck.success) {
      setFieldErrors(clientCheck.error.flatten().fieldErrors);
      setFeedback({
        type: "error",
        message: "Please review the highlighted fields before saving.",
      });
      return;
    }

    setIsSaving(true);
    try {
      const result =
        mode === "create"
          ? await createProjectAction(clientCheck.data)
          : await updateProjectAction(initialProject!.id, clientCheck.data);

      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        setFeedback({ type: "error", message: result.message });
        return;
      }

      setFeedback({ type: "success", message: result.message });
      if (mode === "create") {
        router.replace(`/dashboard/projects/${result.data.id}`);
      }
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  function fieldError(key: string): string | undefined {
    return fieldErrors[key]?.[0];
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard/projects"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Projects</span>
        </Link>

        {mode === "edit" && initialProject?.published && (
          <Button
            variant="outline"
            size="sm"
            render={
              <Link
                href={`/projects/${initialProject.slug}`}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
          >
            View Live Page
          </Button>
        )}
      </div>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {mode === "create" ? "Create Project" : `Edit: ${initialProject?.title ?? ""}`}
        </h1>
        <p className="text-sm text-muted-foreground">
          {mode === "create"
            ? "Add a new project entry to PostgreSQL."
            : "Update project metadata, narrative sections, links, and media references."}
        </p>
      </div>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "flex items-center gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              : "flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300 light:text-emerald-800"
          }
        >
          {feedback.type === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        {/* Section 1: Core Identity & Publication */}
        <section className="glass-panel space-y-5 rounded-2xl p-6">
          <h2 className="text-base font-semibold text-foreground">
            Core Metadata &amp; Visibility
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="project-title">Title *</Label>
              <Input
                id="project-title"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                aria-invalid={Boolean(fieldError("title"))}
                placeholder="e.g. RentNest"
                required
              />
              {fieldError("title") && (
                <p className="text-xs text-destructive">{fieldError("title")}</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="project-slug">URL Slug *</Label>
                {mode === "create" && (
                  <button
                    type="button"
                    onClick={() => setSlugLocked((v) => !v)}
                    className="text-[11px] font-mono text-[color:var(--cyan-accent)] hover:underline"
                  >
                    {slugLocked ? "Unlock auto-slug" : "Editing manually"}
                  </button>
                )}
              </div>
              <Input
                id="project-slug"
                value={slug}
                onChange={(e) => {
                  setSlugLocked(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                aria-invalid={Boolean(fieldError("slug"))}
                placeholder="e.g. rentnest"
                required
              />
              {fieldError("slug") && (
                <p className="text-xs text-destructive">{fieldError("slug")}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="project-category">Category *</Label>
              <Input
                id="project-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-invalid={Boolean(fieldError("category"))}
                placeholder="e.g. Full-Stack"
                required
              />
              {fieldError("category") && (
                <p className="text-xs text-destructive">{fieldError("category")}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="project-status">Lifecycle Status</Label>
              <select
                id="project-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="h-10 w-full rounded border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring"
              >
                <option value="completed">Completed</option>
                <option value="in-progress">In Progress</option>
                <option value="maintained">Maintained</option>
                <option value="open-source">Open Source</option>
                <option value="archived">Archived</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="project-role">Role</Label>
              <Input
                id="project-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Full-Stack Developer"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="project-sort-order">Display Order</Label>
              <Input
                id="project-sort-order"
                type="number"
                min={0}
                max={9999}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                placeholder="Auto-assigned if left empty"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
                className="h-4 w-4 accent-[#00E5FF]"
              />
              <span>Published (visible on public portfolio)</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="h-4 w-4 accent-[#00E5FF]"
              />
              <span>Featured on Homepage (top 3 shown)</span>
            </label>
          </div>
        </section>

        {/* Section 2: Descriptions */}
        <section className="glass-panel space-y-5 rounded-2xl p-6">
          <h2 className="text-base font-semibold text-foreground">Descriptions</h2>

          <div className="space-y-2">
            <Label htmlFor="project-short-desc">Short Description *</Label>
            <Textarea
              id="project-short-desc"
              rows={2}
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              aria-invalid={Boolean(fieldError("shortDescription"))}
              placeholder="Concise summary displayed on project cards and SEO metadata."
              required
            />
            {fieldError("shortDescription") && (
              <p className="text-xs text-destructive">{fieldError("shortDescription")}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="project-full-desc">Full Description</Label>
            <Textarea
              id="project-full-desc"
              rows={5}
              value={fullDescription}
              onChange={(e) => setFullDescription(e.target.value)}
              aria-invalid={Boolean(fieldError("fullDescription"))}
              placeholder="Detailed overview shown on the project case study page."
            />
            {fieldError("fullDescription") && (
              <p className="text-xs text-destructive">{fieldError("fullDescription")}</p>
            )}
          </div>
        </section>

        {/* Section 3: Technical Stack & Details */}
        <section className="glass-panel space-y-6 rounded-2xl p-6">
          <h2 className="text-base font-semibold text-foreground">
            Technical Stack &amp; Case Study Breakdown
          </h2>

          <StringListInput
            id="project-tech-stack"
            label="Tech Stack"
            items={techStack}
            onChange={setTechStack}
            placeholder="e.g. Next.js, TypeScript, Drizzle ORM"
            displayMode="tags"
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <StringListInput
              id="project-features"
              label="Key Features"
              items={features}
              onChange={setFeatures}
              placeholder="Add key feature bullet..."
            />

            <StringListInput
              id="project-challenges"
              label="Engineering Challenges"
              items={challenges}
              onChange={setChallenges}
              placeholder="Add challenge bullet..."
            />

            <StringListInput
              id="project-solutions"
              label="Solutions Implemented"
              items={solutions}
              onChange={setSolutions}
              placeholder="Add solution bullet..."
            />

            <StringListInput
              id="project-lessons"
              label="Lessons Learned"
              items={lessonsLearned}
              onChange={setLessonsLearned}
              placeholder="Add lesson learned..."
            />
          </div>

          <StringListInput
            id="project-future"
            label="Future Improvements"
            items={futureImprovements}
            onChange={setFutureImprovements}
            placeholder="Add planned improvement..."
          />
        </section>

        {/* Section 4: Links & Timeline */}
        <section className="glass-panel space-y-5 rounded-2xl p-6">
          <h2 className="text-base font-semibold text-foreground">Links &amp; Timeline</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="project-live-demo">Live Demo URL</Label>
              <Input
                id="project-live-demo"
                type="url"
                value={liveDemo}
                onChange={(e) => setLiveDemo(e.target.value)}
                placeholder="https://example.vercel.app"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="project-github">GitHub Repository URL</Label>
              <Input
                id="project-github"
                type="url"
                value={github}
                onChange={(e) => setGithub(e.target.value)}
                placeholder="https://github.com/username/repo"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="project-case-study">Case Study URL</Label>
              <Input
                id="project-case-study"
                value={caseStudy}
                onChange={(e) => setCaseStudy(e.target.value)}
                placeholder="https://... or /..."
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="project-docs">Documentation URL</Label>
              <Input
                id="project-docs"
                value={docs}
                onChange={(e) => setDocs(e.target.value)}
                placeholder="https://... or /..."
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="project-timeline-start">Timeline Start</Label>
              <Input
                id="project-timeline-start"
                value={timelineStart}
                onChange={(e) => setTimelineStart(e.target.value)}
                placeholder="e.g. 2026-05"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="project-timeline-end">Timeline End</Label>
              <Input
                id="project-timeline-end"
                value={timelineEnd}
                onChange={(e) => setTimelineEnd(e.target.value)}
                placeholder="e.g. 2026-07 or present"
              />
            </div>
          </div>
          {fieldError("links") && (
            <p className="text-xs text-destructive">{fieldError("links")}</p>
          )}
        </section>

        {/* Section 5: Media Assets (Cloudinary / media_assets ready) */}
        <section className="glass-panel space-y-5 rounded-2xl p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Media References
              </h2>
              <p className="text-xs text-muted-foreground">
                Pick tracked Cloudinary assets directly from the Media Library or enter compatible
                local paths / safe image URLs.
              </p>
            </div>
          </div>

          {linkedMediaAssets.length > 0 && (
            <div className="rounded-xl border border-border/70 bg-muted/25 p-3.5 text-xs">
              <p className="font-mono font-semibold text-foreground">
                Linked <code>media_assets</code> records ({linkedMediaAssets.length})
              </p>
              <ul className="mt-2 space-y-1 text-muted-foreground">
                {linkedMediaAssets.map((asset) => (
                  <li key={asset.id} className="font-mono truncate">
                    • {asset.publicId}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Thumbnail */}
          <div className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <ImageIcon className="h-4 w-4 text-[color:var(--cyan-accent)]" aria-hidden="true" />
                <span>Card Thumbnail</span>
                {thumbnail.publicId && (
                  <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                    Cloudinary ID: {thumbnail.publicId}
                  </span>
                )}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPickerTarget("thumbnail")}
              >
                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Choose from Media Library</span>
              </Button>
            </div>
            {thumbnail.src && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={thumbnail.src}
                alt={thumbnail.alt || "Thumbnail preview"}
                className="h-24 w-40 rounded-lg border border-border/60 object-cover bg-background/50"
              />
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="thumb-src">Image URL / Path</Label>
                <Input
                  id="thumb-src"
                  value={thumbnail.src}
                  onChange={(e) => setThumbnail({ ...thumbnail, src: e.target.value })}
                  placeholder="/images/projects/slug/thumbnail.webp"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="thumb-alt">Alt Text</Label>
                <Input
                  id="thumb-alt"
                  value={thumbnail.alt}
                  onChange={(e) => setThumbnail({ ...thumbnail, alt: e.target.value })}
                  placeholder="Project thumbnail"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="thumb-w">Width</Label>
                  <Input
                    id="thumb-w"
                    type="number"
                    min={0}
                    value={thumbnail.width}
                    onChange={(e) => setThumbnail({ ...thumbnail, width: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="thumb-h">Height</Label>
                  <Input
                    id="thumb-h"
                    type="number"
                    min={0}
                    value={thumbnail.height}
                    onChange={(e) => setThumbnail({ ...thumbnail, height: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Hero Image */}
          <div className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <ImageIcon className="h-4 w-4 text-[color:var(--cyan-accent)]" aria-hidden="true" />
                <span>Detail Hero Image</span>
                {heroImage.publicId && (
                  <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                    Cloudinary ID: {heroImage.publicId}
                  </span>
                )}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPickerTarget("heroImage")}
              >
                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Choose from Media Library</span>
              </Button>
            </div>
            {heroImage.src && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={heroImage.src}
                alt={heroImage.alt || "Hero image preview"}
                className="h-24 w-40 rounded-lg border border-border/60 object-cover bg-background/50"
              />
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="hero-src">Image URL / Path</Label>
                <Input
                  id="hero-src"
                  value={heroImage.src}
                  onChange={(e) => setHeroImage({ ...heroImage, src: e.target.value })}
                  placeholder="/images/projects/slug/hero.webp"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="hero-alt">Alt Text</Label>
                <Input
                  id="hero-alt"
                  value={heroImage.alt}
                  onChange={(e) => setHeroImage({ ...heroImage, alt: e.target.value })}
                  placeholder="Project hero preview"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="hero-w">Width</Label>
                  <Input
                    id="hero-w"
                    type="number"
                    min={0}
                    value={heroImage.width}
                    onChange={(e) => setHeroImage({ ...heroImage, width: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="hero-h">Height</Label>
                  <Input
                    id="hero-h"
                    type="number"
                    min={0}
                    value={heroImage.height}
                    onChange={(e) => setHeroImage({ ...heroImage, height: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Gallery */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-foreground">
                Gallery Images ({gallery.length}/12)
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addGalleryItem}
                disabled={gallery.length >= 12}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Gallery Image</span>
              </Button>
            </div>

            {gallery.map((gItem, idx) => (
              <div
                key={idx}
                className="grid items-end gap-3 rounded-xl border border-border/60 bg-muted/15 p-3.5 sm:grid-cols-2 lg:grid-cols-12"
              >
                <div className="space-y-1 lg:col-span-5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`gallery-src-${idx}`}>URL / Path #{idx + 1}</Label>
                    <button
                      type="button"
                      onClick={() => setPickerTarget({ galleryIndex: idx })}
                      className="text-[11px] font-medium text-[color:var(--cyan-accent)] hover:underline"
                    >
                      Pick Media
                    </button>
                  </div>
                  <Input
                    id={`gallery-src-${idx}`}
                    value={gItem.src}
                    onChange={(e) => updateGalleryItem(idx, { src: e.target.value })}
                    placeholder={`/images/projects/slug/gallery-${idx + 1}.webp`}
                  />
                </div>
                <div className="space-y-1 lg:col-span-3">
                  <Label htmlFor={`gallery-alt-${idx}`}>Alt Text</Label>
                  <Input
                    id={`gallery-alt-${idx}`}
                    value={gItem.alt}
                    onChange={(e) => updateGalleryItem(idx, { alt: e.target.value })}
                  />
                </div>
                <div className="space-y-1 lg:col-span-1">
                  <Label htmlFor={`gallery-w-${idx}`}>W</Label>
                  <Input
                    id={`gallery-w-${idx}`}
                    type="number"
                    min={0}
                    value={gItem.width}
                    onChange={(e) => updateGalleryItem(idx, { width: e.target.value })}
                  />
                </div>
                <div className="space-y-1 lg:col-span-2">
                  <Label htmlFor={`gallery-h-${idx}`}>H</Label>
                  <Input
                    id={`gallery-h-${idx}`}
                    type="number"
                    min={0}
                    value={gItem.height}
                    onChange={(e) => updateGalleryItem(idx, { height: e.target.value })}
                  />
                </div>
                <div className="lg:col-span-1">
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => removeGalleryItem(idx)}
                    aria-label={`Remove gallery image ${idx + 1}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Submit Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            render={<Link href="/dashboard/projects" />}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={isSaving}
            className="rounded-lg font-semibold text-[#030712] light:text-white"
            style={{ backgroundColor: "var(--cyan-accent)" }}
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{mode === "create" ? "Create Project" : "Save Changes"}</span>
              </>
            )}
          </Button>
        </div>
      </form>

      <MediaPickerDialog
        open={pickerTarget !== null}
        title="Pick Project Image from Media Library"
        resourceType="image"
        assets={libraryAssets}
        cloudinaryConfigured={cloudinaryConfigured}
        defaultEntityType="project"
        defaultEntitySlug={slug || null}
        onAssetUploaded={(uploaded) =>
          setLibraryAssets((prev) => [uploaded, ...prev])
        }
        onSelect={(asset) => {
          const pickedDraft: IMediaFormDraft = {
            src: asset.secureUrl,
            alt: asset.alt,
            width: String(asset.width || 1200),
            height: String(asset.height || 675),
            publicId: asset.publicId,
          };

          if (pickerTarget === "thumbnail") {
            setThumbnail((prev) => ({
              ...pickedDraft,
              alt: prev.alt || asset.alt,
            }));
          } else if (pickerTarget === "heroImage") {
            setHeroImage((prev) => ({
              ...pickedDraft,
              alt: prev.alt || asset.alt,
            }));
          } else if (pickerTarget && "galleryIndex" in pickerTarget) {
            const idx = pickerTarget.galleryIndex;
            setGallery((prev) =>
              prev.map((item, i) =>
                i === idx
                  ? { ...pickedDraft, alt: item.alt || asset.alt }
                  : item,
              ),
            );
          }
          setPickerTarget(null);
        }}
        onClose={() => setPickerTarget(null)}
      />
    </div>
  );
}
