"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  FileText,
  Grid,
  Image as ImageIcon,
  Link2,
  List,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import type { MediaEntityType } from "@/db/schema";
import {
  deleteMediaAssetAction,
  replaceMediaAssetAction,
  updateMediaAssetMetadataAction,
} from "@/lib/cms/actions";
import { uploadFileToCloudinary } from "@/lib/cms/cloudinary-browser-upload";
import type { IAdminMediaAssetRecord, IMediaListResult } from "@/lib/cms/media-service";
import { mediaMetadataUpdateSchema } from "@/lib/cms/validators";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface IMediaLibraryManagerProps {
  data: IMediaListResult;
  initialQuery: {
    search: string;
    resourceType: string;
    entityType: string;
    projectSlug: string;
    unreferencedOnly: boolean;
  };
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function isCloudinaryAssetUrl(url: string): boolean {
  try {
    return new URL(url).hostname === "res.cloudinary.com";
  } catch {
    return false;
  }
}

export function MediaLibraryManager({
  data,
  initialQuery,
}: IMediaLibraryManagerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [searchInput, setSearchInput] = useState(initialQuery.search);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Upload state
  const [uploadResourceType, setUploadResourceType] = useState<"image" | "raw">("image");
  const [uploadAlt, setUploadAlt] = useState("");
  const [uploadEntityType, setUploadEntityType] = useState<"" | MediaEntityType>("");
  const [uploadEntitySlug, setUploadEntitySlug] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  // Metadata edit modal state
  const [editTarget, setEditTarget] = useState<{
    id: number;
    publicId: string;
    alt: string;
    entityType: "" | MediaEntityType;
    entitySlug: string;
  } | null>(null);
  const [editFieldErrors, setEditFieldErrors] = useState<Record<string, string[]>>({});
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Replace modal state
  const [replaceTarget, setReplaceTarget] = useState<IAdminMediaAssetRecord | null>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replaceAlt, setReplaceAlt] = useState("");
  const [isReplacing, setIsReplacing] = useState(false);

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = useState<IAdminMediaAssetRecord | null>(null);
  const [detachOnlyOnDelete, setDetachOnlyOnDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    setSearchInput(initialQuery.search);
  }, [initialQuery.search]);

  useEffect(() => {
    if (!editTarget && !replaceTarget) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSavingEdit && !isReplacing) {
        setEditTarget(null);
        setReplaceTarget(null);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [editTarget, replaceTarget, isSavingEdit, isReplacing]);

  function pushQuery(next: {
    q?: string;
    resourceType?: string;
    entityType?: string;
    project?: string;
    unref?: boolean;
    page?: number;
  }) {
    const params = new URLSearchParams(searchParams.toString());
    if (next.q !== undefined) {
      if (next.q.trim()) params.set("q", next.q.trim());
      else params.delete("q");
    }
    if (next.resourceType !== undefined) {
      if (next.resourceType === "all") params.delete("resourceType");
      else params.set("resourceType", next.resourceType);
    }
    if (next.entityType !== undefined) {
      if (next.entityType === "all") params.delete("entityType");
      else params.set("entityType", next.entityType);
    }
    if (next.project !== undefined) {
      if (!next.project) params.delete("project");
      else params.set("project", next.project);
    }
    if (next.unref !== undefined) {
      if (!next.unref) params.delete("unref");
      else params.set("unref", "1");
    }
    if (next.page !== undefined) {
      if (next.page <= 1) params.delete("page");
      else params.set("page", String(next.page));
    }

    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `/dashboard/media?${qs}` : "/dashboard/media");
    });
  }

  async function handleCopyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback({ type: "success", message: "Copied asset URL to clipboard." });
    } catch {
      setFeedback({ type: "error", message: "Unable to copy URL to clipboard." });
    }
  }

  async function handleUploadSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFile || isUploading) return;

    setFeedback(null);
    setIsUploading(true);
    try {
      const result = await uploadFileToCloudinary({
        file: selectedFile,
        resourceType: uploadResourceType,
        alt: uploadAlt,
        entityType: uploadEntityType || null,
        entitySlug: uploadEntitySlug.trim() || null,
      });

      if (!result.ok || !result.asset) {
        setFeedback({
          type: "error",
          message: result.ok ? "Upload succeeded without metadata record." : result.message,
        });
        return;
      }

      setSelectedFile(null);
      setUploadAlt("");
      setUploadEntitySlug("");
      setFeedback({
        type: "success",
        message: `Uploaded and registered "${result.asset.publicId}".`,
      });
      router.refresh();
    } finally {
      setIsUploading(false);
    }
  }

  async function handleSaveEditMetadata(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editTarget || isSavingEdit) return;

    setEditFieldErrors({});
    setFeedback(null);

    const payload = {
      alt: editTarget.alt,
      entityType: editTarget.entityType || null,
      entitySlug: editTarget.entitySlug.trim() || null,
    };

    const clientCheck = mediaMetadataUpdateSchema.safeParse(payload);
    if (!clientCheck.success) {
      setEditFieldErrors(clientCheck.error.flatten().fieldErrors);
      return;
    }

    setIsSavingEdit(true);
    try {
      const res = await updateMediaAssetMetadataAction(editTarget.id, payload);
      if (!res.ok) {
        setEditFieldErrors(res.fieldErrors ?? {});
        setFeedback({ type: "error", message: res.message });
        return;
      }
      setEditTarget(null);
      setFeedback({ type: "success", message: res.message });
      router.refresh();
    } finally {
      setIsSavingEdit(false);
    }
  }

  async function handleConfirmReplace(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!replaceTarget || !replaceFile || isReplacing) return;
    if (replaceTarget.resourceType === "video") {
      setFeedback({
        type: "error",
        message: "Replacing existing video assets is not supported.",
      });
      return;
    }

    setFeedback(null);
    setIsReplacing(true);
    try {
      const resourceType = replaceTarget.resourceType;
      const uploadRes = await uploadFileToCloudinary(
        {
          file: replaceFile,
          resourceType,
          alt: replaceAlt || replaceTarget.alt,
          entityType: replaceTarget.entityType,
          entitySlug: replaceTarget.entitySlug,
        },
        { skipRegisterInLibrary: true },
      );

      if (!uploadRes.ok) {
        setFeedback({ type: "error", message: uploadRes.message });
        return;
      }

      const replaceRes = await replaceMediaAssetAction(
        replaceTarget.id,
        uploadRes.uploadedPayload,
      );
      if (!replaceRes.ok) {
        setFeedback({ type: "error", message: replaceRes.message });
        return;
      }

      setReplaceTarget(null);
      setReplaceFile(null);
      setFeedback({ type: "success", message: replaceRes.message });
      router.refresh();
    } finally {
      setIsReplacing(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    setFeedback(null);
    try {
      const res = await deleteMediaAssetAction(deleteTarget.id, {
        detachMetadataOnly: detachOnlyOnDelete,
      });
      if (!res.ok) {
        setFeedback({ type: "error", message: res.message });
        setDeleteTarget(null);
        return;
      }
      setDeleteTarget(null);
      setDetachOnlyOnDelete(false);
      setFeedback({ type: "success", message: res.message });
      router.refresh();
    } finally {
      setIsDeleting(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(data.filteredTotal / data.pageSize));
  const deleteNeedsDetachFallback =
    deleteTarget !== null &&
    !deleteTarget.isReferenced &&
    isCloudinaryAssetUrl(deleteTarget.secureUrl) &&
    !data.cloudinaryConfigured;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Media Library
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {data.counts.all} tracked assets ({data.counts.images} images · {data.counts.raw}{" "}
            PDFs · {data.counts.unreferenced} unreferenced).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-mono ${
              data.cloudinaryConfigured
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300 light:text-emerald-800"
                : "border-amber-500/35 bg-amber-500/10 text-amber-200 light:text-amber-900"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                data.cloudinaryConfigured ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {data.cloudinaryConfigured
              ? "Cloudinary Signed Upload Ready"
              : "Cloudinary Credentials Not Configured"}
          </span>

          <div className="flex rounded-lg border border-border bg-muted/20 p-0.5">
            <Button
              type="button"
              variant={viewMode === "grid" ? "secondary" : "ghost"}
              size="icon-sm"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
            >
              <Grid className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant={viewMode === "list" ? "secondary" : "ghost"}
              size="icon-sm"
              onClick={() => setViewMode("list")}
              aria-label="List view"
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              : "flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300 light:text-emerald-800"
          }
        >
          {feedback.type === "error" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Authenticated Signed Cloudinary Upload Card */}
      <form
        onSubmit={handleUploadSubmit}
        className="glass-panel rounded-2xl border border-border p-5 space-y-4"
      >
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-foreground">Upload New Asset</h3>
            <p className="text-xs text-muted-foreground">
              Authenticated server-validated Cloudinary upload, then metadata registration in
              PostgreSQL (3 MiB max per image or PDF). Video uploads are not supported;
              API secret stays strictly server-side.
            </p>
          </div>
        </div>

        {!data.cloudinaryConfigured && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 light:text-amber-900">
            Live Cloudinary uploads are disabled until{" "}
            <code>CLOUDINARY_CLOUD_NAME</code>, <code>CLOUDINARY_API_KEY</code>, and{" "}
            <code>CLOUDINARY_API_SECRET</code> are configured in server environment variables.
            Existing tracked assets remain browsable and selectable across Projects, Profile,
            and Resume editors.
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="space-y-1.5 lg:col-span-2">
            <Label htmlFor="upload-type">Resource Type</Label>
            <select
              id="upload-type"
              value={uploadResourceType}
              onChange={(e) => {
                setUploadResourceType(e.target.value as "image" | "raw");
                setSelectedFile(null);
              }}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="image">Image</option>
              <option value="raw">PDF Document</option>
            </select>
          </div>

          <div className="space-y-1.5 lg:col-span-4">
            <Label htmlFor="upload-file">Choose File</Label>
            <Input
              id="upload-file"
              type="file"
              accept={
                uploadResourceType === "raw"
                  ? "application/pdf,.pdf"
                  : "image/jpeg,image/png,image/webp,image/avif,image/gif"
              }
              disabled={!data.cloudinaryConfigured || isUploading}
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            />
          </div>

          <div className="space-y-1.5 lg:col-span-2">
            <Label htmlFor="upload-entity-type">Associate With</Label>
            <select
              id="upload-entity-type"
              value={uploadEntityType}
              onChange={(e) =>
                setUploadEntityType(e.target.value as "" | MediaEntityType)
              }
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="">General Library</option>
              <option value="project">Project</option>
              <option value="profile">Profile</option>
              <option value="resume">Resume</option>
            </select>
          </div>

          <div className="space-y-1.5 lg:col-span-2">
            <Label htmlFor="upload-entity-slug">Entity Slug (opt.)</Label>
            <Input
              id="upload-entity-slug"
              list="media-project-slugs"
              value={uploadEntitySlug}
              onChange={(e) => setUploadEntitySlug(e.target.value.toLowerCase())}
              placeholder="e.g. rentnest"
            />
          </div>

          <div className="space-y-1.5 lg:col-span-2">
            <Label htmlFor="upload-alt">Alt Text</Label>
            <Input
              id="upload-alt"
              value={uploadAlt}
              onChange={(e) => setUploadAlt(e.target.value)}
              placeholder="Descriptive label"
            />
          </div>
        </div>

        <div className="flex items-center justify-end">
          <Button
            type="submit"
            disabled={!data.cloudinaryConfigured || !selectedFile || isUploading}
          >
            {isUploading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isUploading ? "Uploading to Cloudinary..." : "Upload Asset"}</span>
          </Button>
        </div>
      </form>

      {/* Filters */}
      <div className="glass-panel rounded-2xl border border-border p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              pushQuery({ q: searchInput, page: 1 });
            }}
            className="flex gap-2 lg:col-span-4"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                aria-label="Search media assets"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search public ID, alt text, slug..."
                className="pl-9"
              />
            </div>
            <Button type="submit" variant="outline" disabled={isPending}>
              Find
            </Button>
          </form>

          <div className="lg:col-span-2">
            <select
              aria-label="Filter by media type"
              value={initialQuery.resourceType}
              onChange={(e) => pushQuery({ resourceType: e.target.value, page: 1 })}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="all">All formats</option>
              <option value="image">Images</option>
              <option value="raw">Documents (PDF)</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              aria-label="Filter by entity type"
              value={initialQuery.entityType}
              onChange={(e) => pushQuery({ entityType: e.target.value, page: 1 })}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="all">All categories</option>
              <option value="project">Projects</option>
              <option value="profile">Profile</option>
              <option value="resume">Resume</option>
              <option value="unassigned">Unassigned</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              aria-label="Filter by project"
              value={initialQuery.projectSlug}
              onChange={(e) => pushQuery({ project: e.target.value, page: 1 })}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="">All projects</option>
              {data.projectOptions.map((proj) => (
                <option key={proj.slug} value={proj.slug}>
                  {proj.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center lg:col-span-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={initialQuery.unreferencedOnly}
                onChange={(e) => pushQuery({ unref: e.target.checked, page: 1 })}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span>Orphans only</span>
            </label>
          </div>
        </div>
      </div>

      {/* Results */}
      {data.items.length === 0 ? (
        <div className="glass-panel rounded-2xl border border-border px-6 py-14 text-center">
          <ImageIcon className="mx-auto h-10 w-10 text-muted-foreground/70" aria-hidden="true" />
          <h3 className="mt-3 text-base font-semibold text-foreground">
            {data.total === 0
              ? "No tracked assets in Media Library yet"
              : "No assets match the current filters"}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {data.total === 0
              ? "Upload an image or PDF above (when Cloudinary is configured) or run Cloudinary media migration."
              : "Reset search terms or clear filters to browse all stored assets."}
          </p>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map((asset) => (
            <article
              key={asset.id}
              className="glass-panel flex flex-col justify-between overflow-hidden rounded-2xl border border-border"
            >
              <div>
                {asset.resourceType === "image" ? (
                  <div className="relative h-44 w-full border-b border-border/60 bg-muted/30">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={asset.secureUrl}
                      alt={asset.alt || asset.publicId}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex h-32 w-full flex-col items-center justify-center gap-2 border-b border-border/60 bg-muted/30 text-[color:var(--cyan-accent)]">
                    <FileText className="h-10 w-10" aria-hidden="true" />
                    <span className="font-mono text-xs uppercase">
                      {asset.format || "PDF"} Document
                    </span>
                  </div>
                )}

                <div className="space-y-2.5 p-4">
                  <div>
                    <p className="truncate font-mono text-xs font-semibold text-foreground" title={asset.publicId}>
                      {asset.publicId}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                      {asset.alt || "No alt description"}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                    <span className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground">
                      {asset.format?.toUpperCase() ?? asset.resourceType}
                    </span>
                    {asset.width && asset.height && (
                      <span className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground">
                        {asset.width}×{asset.height}
                      </span>
                    )}
                    <span className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground">
                      {formatBytes(asset.bytes)}
                    </span>
                    {(asset.isDeleting || asset.isRetired) && (
                      <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-amber-700 dark:text-amber-300">
                        {asset.isDeleting ? "Deletion pending" : "Retired"}
                      </span>
                    )}
                    {asset.entityType && (
                      <span className="rounded border border-[color:var(--cyan-accent)]/30 bg-[color:var(--cyan-accent)]/10 px-1.5 py-0.5 text-[color:var(--cyan-accent)]">
                        {asset.entityType}
                        {asset.entitySlug ? `:${asset.entitySlug}` : ""}
                      </span>
                    )}
                  </div>

                  {asset.isReferenced ? (
                    <div className="rounded-lg border border-border/70 bg-muted/20 p-2 text-[11px] text-muted-foreground">
                      <p className="flex items-center gap-1 font-semibold text-foreground">
                        <Link2 className="h-3 w-3 text-[color:var(--cyan-accent)]" aria-hidden="true" />
                        Referenced ({asset.references.length})
                      </p>
                      <p className="mt-0.5 line-clamp-1">
                        {asset.references.map((r) => `${r.label} (${r.field})`).join(", ")}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] font-mono text-muted-foreground/80">
                      Unreferenced orphan asset
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-border/60 bg-muted/15 px-4 py-2.5">
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleCopyUrl(asset.secureUrl)}
                    aria-label={`Copy URL for ${asset.publicId}`}
                    title="Copy URL"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    render={
                      <a
                        href={asset.secureUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${asset.publicId}`}
                        title="Open asset"
                      />
                    }
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditFieldErrors({});
                      setEditTarget({
                        id: asset.id,
                        publicId: asset.publicId,
                        alt: asset.alt,
                        entityType: asset.entityType ?? "",
                        entitySlug: asset.entitySlug ?? "",
                      });
                    }}
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Meta</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={
                      !data.cloudinaryConfigured ||
                      asset.resourceType === "video" ||
                      asset.isDeleting ||
                      asset.isRetired
                    }
                    onClick={() => {
                      setReplaceAlt(asset.alt);
                      setReplaceFile(null);
                      setReplaceTarget(asset);
                    }}
                    title={
                      data.cloudinaryConfigured
                        ? asset.resourceType === "video"
                          ? "Replacing existing video assets is not supported"
                          : asset.isDeleting || asset.isRetired
                            ? "This asset is pending deletion or retired"
                          : "Replace asset preserving references"
                        : "Requires Cloudinary credentials"
                    }
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Replace</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() => {
                      setDetachOnlyOnDelete(false);
                      setDeleteTarget(asset);
                    }}
                    aria-label={`Delete ${asset.publicId}`}
                    className="border-destructive/30 text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="glass-panel divide-y divide-border/70 rounded-2xl border border-border overflow-hidden">
          {data.items.map((asset) => (
            <div
              key={asset.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                {asset.resourceType === "image" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={asset.secureUrl}
                    alt={asset.alt || asset.publicId}
                    className="h-12 w-16 shrink-0 rounded-lg border border-border/60 object-cover bg-muted/30"
                  />
                ) : (
                  <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/30 text-[color:var(--cyan-accent)]">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </div>
                )}

                <div className="min-w-0">
                  <p className="truncate font-mono text-xs font-semibold text-foreground">
                    {asset.publicId}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {asset.alt || "No alt description"} ·{" "}
                    {asset.format?.toUpperCase() ?? asset.resourceType} ·{" "}
                    {formatBytes(asset.bytes)}
                    {asset.isReferenced
                      ? ` · Referenced (${asset.references.length})`
                      : " · Unreferenced"}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleCopyUrl(asset.secureUrl)}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy URL</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditFieldErrors({});
                    setEditTarget({
                      id: asset.id,
                      publicId: asset.publicId,
                      alt: asset.alt,
                      entityType: asset.entityType ?? "",
                      entitySlug: asset.entitySlug ?? "",
                    });
                  }}
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={() => {
                    setDetachOnlyOnDelete(false);
                    setDeleteTarget(asset);
                  }}
                  aria-label={`Delete ${asset.publicId}`}
                  className="border-destructive/30 text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-border/60 pt-4 text-xs text-muted-foreground">
          <span>
            Page {data.page} of {totalPages} ({data.filteredTotal} matching assets)
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={data.page <= 1 || isPending}
              onClick={() => pushQuery({ page: data.page - 1 })}
            >
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={data.page >= totalPages || isPending}
              onClick={() => pushQuery({ page: data.page + 1 })}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <datalist id="media-project-slugs">
        {data.projectOptions.map((proj) => (
          <option key={proj.slug} value={proj.slug}>
            {proj.title}
          </option>
        ))}
      </datalist>

      {/* Edit Metadata Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => {
              if (!isSavingEdit) setEditTarget(null);
            }}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="media-meta-title"
            className="glass-panel relative z-10 w-full max-w-md rounded-2xl border border-border p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 id="media-meta-title" className="text-base font-bold text-foreground">
                Edit Asset Metadata
              </h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                disabled={isSavingEdit}
                aria-label="Close metadata modal"
                className="rounded-lg p-1 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveEditMetadata} className="mt-4 space-y-4">
              <p className="truncate font-mono text-xs text-muted-foreground">
                {editTarget.publicId}
              </p>

              <div className="space-y-1.5">
                <Label htmlFor="meta-alt">Alt Text</Label>
                <Input
                  id="meta-alt"
                  value={editTarget.alt}
                  onChange={(e) =>
                    setEditTarget((prev) =>
                      prev ? { ...prev, alt: e.target.value } : null,
                    )
                  }
                  placeholder="Describe this image or document"
                />
                {editFieldErrors.alt && (
                  <p className="text-xs text-destructive">{editFieldErrors.alt[0]}</p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="meta-entity-type">Entity Type</Label>
                  <select
                    id="meta-entity-type"
                    value={editTarget.entityType}
                    onChange={(e) =>
                      setEditTarget((prev) =>
                        prev
                          ? { ...prev, entityType: e.target.value as "" | MediaEntityType }
                          : null,
                      )
                    }
                    className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                  >
                    <option value="">Unassigned</option>
                    <option value="project">Project</option>
                    <option value="profile">Profile</option>
                    <option value="resume">Resume</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="meta-entity-slug">Entity Slug</Label>
                  <Input
                    id="meta-entity-slug"
                    list="media-project-slugs"
                    value={editTarget.entitySlug}
                    onChange={(e) =>
                      setEditTarget((prev) =>
                        prev ? { ...prev, entitySlug: e.target.value.toLowerCase() } : null,
                      )
                    }
                    placeholder="e.g. rentnest"
                  />
                  {editFieldErrors.entitySlug && (
                    <p className="text-xs text-destructive">
                      {editFieldErrors.entitySlug[0]}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditTarget(null)}
                  disabled={isSavingEdit}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSavingEdit}>
                  {isSavingEdit && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>Save Metadata</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Replace Asset Modal */}
      {replaceTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => {
              if (!isReplacing) setReplaceTarget(null);
            }}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="media-replace-title"
            className="glass-panel relative z-10 w-full max-w-md rounded-2xl border border-border p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 id="media-replace-title" className="text-base font-bold text-foreground">
                Replace Media Asset Safely
              </h3>
              <button
                type="button"
                onClick={() => setReplaceTarget(null)}
                disabled={isReplacing}
                aria-label="Close replace modal"
                className="rounded-lg p-1 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleConfirmReplace} className="mt-4 space-y-4">
              <p className="text-xs text-muted-foreground">
                Uploads a replacement file first, updates{" "}
                <strong>{replaceTarget.references.length}</strong> live reference(s) atomically,
                and removes the previous asset only after references are switched.
              </p>

              <div className="space-y-1.5">
                <Label htmlFor="replace-file">Replacement File</Label>
                <Input
                  id="replace-file"
                  type="file"
                  accept={
                    replaceTarget.resourceType === "raw"
                      ? "application/pdf,.pdf"
                      : "image/jpeg,image/png,image/webp,image/avif,image/gif"
                  }
                  onChange={(e) => setReplaceFile(e.target.files?.[0] ?? null)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="replace-alt">Updated Alt Text</Label>
                <Input
                  id="replace-alt"
                  value={replaceAlt}
                  onChange={(e) => setReplaceAlt(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReplaceTarget(null)}
                  disabled={isReplacing}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={!replaceFile || isReplacing}>
                  {isReplacing && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>Upload &amp; Replace</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Safe Delete Dialog */}
      {deleteTarget && (
        <ConfirmDialog
          open={deleteTarget !== null}
          title="Delete Media Asset"
          description={`Inspecting "${deleteTarget.publicId}" (${deleteTarget.resourceType}).`}
          warning={
            deleteTarget.isReferenced
              ? `Blocked: Still referenced by ${deleteTarget.references.map((r) => `${r.label} (${r.field})`).join(", ")}. Replace or remove all references before deleting.`
              : deleteNeedsDetachFallback
                ? "Cloudinary credentials are not configured on the server, so the remote Cloudinary file will NOT be deleted. Only enable DB detach below if cleaning local metadata."
                : isCloudinaryAssetUrl(deleteTarget.secureUrl)
                  ? "This will permanently delete the remote Cloudinary file and its PostgreSQL metadata record."
                  : "This will remove the metadata record from PostgreSQL."
          }
          confirmLabel={
            deleteNeedsDetachFallback && detachOnlyOnDelete
              ? "Remove DB Metadata Only"
              : "Delete Asset"
          }
          confirmDisabled={
            deleteTarget.isReferenced || (deleteNeedsDetachFallback && !detachOnlyOnDelete)
          }
          isLoading={isDeleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => {
            setDetachOnlyOnDelete(false);
            setDeleteTarget(null);
          }}
        >
          {deleteNeedsDetachFallback && (
            <label className="mt-3 flex items-start gap-2 rounded-lg border border-border/70 bg-muted/20 p-2.5 text-xs text-foreground">
              <input
                type="checkbox"
                checked={detachOnlyOnDelete}
                onChange={(e) => setDetachOnlyOnDelete(e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 rounded border-border accent-primary"
              />
              <span>
                Remove database metadata record only (remote Cloudinary asset stays untouched)
              </span>
            </label>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
