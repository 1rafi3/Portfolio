"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  FileText,
  Image as ImageIcon,
  Loader2,
  Search,
  Upload,
  X,
} from "lucide-react";

import type { MediaEntityType, MediaResourceType } from "@/db/schema";
import type { IAdminMediaAssetRecord } from "@/lib/cms/media-service";
import { uploadFileToCloudinary } from "@/lib/cms/cloudinary-browser-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface IMediaPickerDialogProps {
  open: boolean;
  title?: string;
  resourceType?: MediaResourceType;
  assets: IAdminMediaAssetRecord[];
  cloudinaryConfigured: boolean;
  defaultEntityType?: MediaEntityType | null;
  defaultEntitySlug?: string | null;
  onSelect: (asset: IAdminMediaAssetRecord) => void;
  onAssetUploaded?: (asset: IAdminMediaAssetRecord) => void;
  onClose: () => void;
}

export function MediaPickerDialog({
  open,
  title = "Select from Media Library",
  resourceType = "image",
  assets,
  cloudinaryConfigured,
  defaultEntityType = null,
  defaultEntitySlug = null,
  onSelect,
  onAssetUploaded,
  onClose,
}: IMediaPickerDialogProps) {
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState<"all" | MediaEntityType>("all");
  const [uploadAlt, setUploadAlt] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isUploading) {
        onClose();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, isUploading, onClose]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((item) => {
      if (item.isDeleting || item.isRetired) return false;
      if (item.resourceType !== resourceType) return false;
      if (entityFilter !== "all" && item.entityType !== entityFilter) return false;
      if (!q) return true;
      const haystack = `${item.publicId} ${item.alt} ${item.entitySlug ?? ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [assets, resourceType, entityFilter, search]);

  if (!open) return null;

  async function handleQuickUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || isUploading) return;

    setUploadError(null);
    setIsUploading(true);
    try {
      const result = await uploadFileToCloudinary({
        file,
        resourceType: resourceType === "raw" ? "raw" : "image",
        alt: uploadAlt,
        entityType: defaultEntityType,
        entitySlug: defaultEntitySlug,
      });

      if (!result.ok || !result.asset) {
        setUploadError(result.ok ? "Upload completed without asset record." : result.message);
        return;
      }

      onAssetUploaded?.(result.asset);
      onSelect(result.asset);
      onClose();
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/75"
        onClick={() => {
          if (!isUploading) onClose();
        }}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="media-picker-title"
        className="glass-panel relative z-10 flex max-h-[88vh] w-full max-w-4xl flex-col rounded-2xl border border-border p-5 sm:p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-4">
          <div>
            <h3 id="media-picker-title" className="text-lg font-bold text-foreground">
              {title}
            </h3>
            <p className="text-xs text-muted-foreground">
              Pick an existing tracked asset from Media Library{" "}
              {cloudinaryConfigured
                ? "or upload a new file directly to Cloudinary."
                : "(Cloudinary upload disabled until server credentials are configured)."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isUploading}
            aria-label="Close media picker"
            className="rounded-lg p-1.5 text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Filter + Upload bar */}
        <div className="mt-4 grid gap-3 sm:grid-cols-12 sm:items-end">
          <div className="space-y-1 sm:col-span-5">
            <Label htmlFor="picker-search">Search Assets</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="picker-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search public ID, alt, project slug..."
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1 sm:col-span-3">
            <Label htmlFor="picker-entity">Filter Usage</Label>
            <select
              id="picker-entity"
              value={entityFilter}
              onChange={(e) =>
                setEntityFilter(e.target.value as "all" | MediaEntityType)
              }
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All types</option>
              <option value="project">Project</option>
              <option value="profile">Profile</option>
              <option value="resume">Resume</option>
            </select>
          </div>

          <div className="space-y-1 sm:col-span-4">
            <Label htmlFor="picker-upload-alt">Quick Upload (with Alt Text)</Label>
            <div className="flex items-center gap-2">
              <Input
                id="picker-upload-alt"
                value={uploadAlt}
                onChange={(e) => setUploadAlt(e.target.value)}
                placeholder="Alt text..."
                disabled={!cloudinaryConfigured || isUploading}
              />
              <label
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium ${
                  cloudinaryConfigured && !isUploading
                    ? "cursor-pointer border-[color:var(--cyan-accent)]/40 bg-[color:var(--cyan-accent)]/12 text-[color:var(--cyan-accent)] hover:bg-[color:var(--cyan-accent)]/20"
                    : "cursor-not-allowed border-border/60 bg-muted/40 text-muted-foreground opacity-60"
                }`}
              >
                {isUploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Upload</span>
                <input
                  type="file"
                  className="sr-only"
                  accept={
                    resourceType === "raw"
                      ? "application/pdf,.pdf"
                      : "image/jpeg,image/png,image/webp,image/avif,image/gif"
                  }
                  disabled={!cloudinaryConfigured || isUploading}
                  onChange={handleQuickUpload}
                />
              </label>
            </div>
          </div>
        </div>

        {uploadError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{uploadError}</span>
          </div>
        )}

        {/* Asset Grid */}
        <div className="mt-4 flex-1 overflow-y-auto pr-1">
          {filteredAssets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border/80 py-12 text-center text-sm text-muted-foreground">
              {resourceType === "raw"
                ? "No PDF assets found in Media Library matching this filter."
                : "No image assets found in Media Library matching this filter."}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredAssets.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item);
                    onClose();
                  }}
                  className="group flex flex-col overflow-hidden rounded-xl border border-border/80 bg-muted/20 text-left transition-colors hover:border-[color:var(--cyan-accent)]/50 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {item.resourceType === "image" ? (
                    <div className="relative h-32 w-full bg-background/60">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.secureUrl}
                        alt={item.alt || item.publicId}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="flex h-24 w-full items-center justify-center bg-background/50 text-[color:var(--cyan-accent)]">
                      <FileText className="h-8 w-8" aria-hidden="true" />
                    </div>
                  )}

                  <div className="flex flex-1 flex-col justify-between gap-1.5 p-3">
                    <div>
                      <p className="truncate font-mono text-xs font-semibold text-foreground">
                        {item.publicId}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                        {item.alt || "No alt text"}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-muted-foreground">
                      <span>
                        {item.format?.toUpperCase() ?? item.resourceType}
                        {item.width && item.height ? ` · ${item.width}x${item.height}` : ""}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[color:var(--cyan-accent)] opacity-0 group-hover:opacity-100">
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Select
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Showing {filteredAssets.length} tracked asset(s)
          </span>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
