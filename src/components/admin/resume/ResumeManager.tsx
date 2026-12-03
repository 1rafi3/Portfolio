"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
} from "lucide-react";

import {
  activateResumeMediaAssetAction,
  updateResumeDocumentAction,
} from "@/lib/cms/actions";
import { uploadFileToCloudinary } from "@/lib/cms/cloudinary-browser-upload";
import type { IAdminMediaAssetRecord } from "@/lib/cms/media-service";
import type {
  IAdminResumeRecord,
  IResumeMediaOption,
} from "@/lib/cms/resume-service";
import { resumeUpdateInputSchema } from "@/lib/cms/validators";
import type { IResumeVersion } from "@/types/resume";
import { MediaPickerDialog } from "@/components/admin/media/MediaPickerDialog";
import { StringListInput } from "@/components/admin/StringListInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface IResumeManagerProps {
  initialResume: IAdminResumeRecord;
  initialResumeAssets: IResumeMediaOption[];
  pickerAssets: IAdminMediaAssetRecord[];
  cloudinaryConfigured: boolean;
}

export function ResumeManager({
  initialResume,
  initialResumeAssets,
  pickerAssets,
  cloudinaryConfigured,
}: IResumeManagerProps) {
  const router = useRouter();
  const [resumeAssets, setResumeAssets] =
    useState<IResumeMediaOption[]>(initialResumeAssets);
  const [libraryAssets, setLibraryAssets] =
    useState<IAdminMediaAssetRecord[]>(pickerAssets);

  const [fileUrl, setFileUrl] = useState(initialResume.fileUrl);
  const [filePublicId, setFilePublicId] = useState(initialResume.filePublicId ?? "");
  const [fileSize, setFileSize] = useState(initialResume.fileSize ?? "");
  const [lastUpdated, setLastUpdated] = useState(initialResume.lastUpdated);
  const [available, setAvailable] = useState(initialResume.available);
  const [highlights, setHighlights] = useState<string[]>(initialResume.highlights);
  const [versions, setVersions] = useState<IResumeVersion[]>(initialResume.versions);

  const [showPreview, setShowPreview] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfAlt, setPdfAlt] = useState("Curriculum Vitae PDF");
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [activatingId, setActivatingId] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    setResumeAssets(initialResumeAssets);
  }, [initialResumeAssets]);

  useEffect(() => {
    setLibraryAssets(pickerAssets);
  }, [pickerAssets]);

  async function handleUploadResumePdf(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pdfFile || isUploadingPdf) return;

    setFeedback(null);
    setIsUploadingPdf(true);
    try {
      const uploadRes = await uploadFileToCloudinary({
        file: pdfFile,
        resourceType: "raw",
        alt: pdfAlt.trim() || "Resume PDF",
        entityType: "resume",
        entitySlug: "cv",
        publicIdHint: "resume-cv",
      });

      if (!uploadRes.ok || !uploadRes.asset) {
        setFeedback({
          type: "error",
          message: uploadRes.ok
            ? "Upload completed without asset metadata."
            : uploadRes.message,
        });
        return;
      }

      const uploaded = uploadRes.asset;
      setResumeAssets((prev) => [
        {
          id: uploaded.id,
          publicId: uploaded.publicId,
          secureUrl: uploaded.secureUrl,
          format: uploaded.format,
          bytes: uploaded.bytes,
          alt: uploaded.alt,
          updatedAt: uploaded.updatedAt,
        },
        ...prev,
      ]);
      setLibraryAssets((prev) => [uploaded, ...prev]);

      // Automatically promote newly uploaded PDF as the active resume? Keep explicit or activate right away:
      const activateRes = await activateResumeMediaAssetAction(
        uploaded.id,
        new Date().toISOString().slice(0, 7),
      );
      if (activateRes.ok) {
        setFileUrl(activateRes.data.fileUrl);
        setFilePublicId(activateRes.data.filePublicId ?? "");
        setFileSize(activateRes.data.fileSize ?? "");
        setLastUpdated(activateRes.data.lastUpdated);
        setAvailable(activateRes.data.available);
        setFeedback({
          type: "success",
          message: `Uploaded "${uploaded.publicId}" and set it as active resume PDF.`,
        });
      } else {
        setFeedback({
          type: "success",
          message: `Uploaded "${uploaded.publicId}" to Media Library.`,
        });
      }

      setPdfFile(null);
      router.refresh();
    } finally {
      setIsUploadingPdf(false);
    }
  }

  async function handleActivateAsset(assetId: number) {
    if (activatingId !== null) return;
    setActivatingId(assetId);
    setFeedback(null);
    try {
      const res = await activateResumeMediaAssetAction(
        assetId,
        new Date().toISOString().slice(0, 7),
      );
      if (!res.ok) {
        setFeedback({ type: "error", message: res.message });
        return;
      }
      setFileUrl(res.data.fileUrl);
      setFilePublicId(res.data.filePublicId ?? "");
      setFileSize(res.data.fileSize ?? "");
      setLastUpdated(res.data.lastUpdated);
      setAvailable(res.data.available);
      setFeedback({ type: "success", message: res.message });
      router.refresh();
    } finally {
      setActivatingId(null);
    }
  }

  async function handleSaveResume(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    setFieldErrors({});
    setFeedback(null);

    const payload = {
      fileUrl,
      filePublicId: filePublicId.trim() || null,
      fileSize: fileSize.trim() || null,
      lastUpdated,
      available,
      versions,
      highlights,
    };

    const clientCheck = resumeUpdateInputSchema.safeParse(payload);
    if (!clientCheck.success) {
      setFieldErrors(clientCheck.error.flatten().fieldErrors);
      setFeedback({
        type: "error",
        message: "Please review highlighted Resume fields before saving.",
      });
      return;
    }

    setIsSaving(true);
    try {
      const res = await updateResumeDocumentAction(payload);
      if (!res.ok) {
        setFieldErrors(res.fieldErrors ?? {});
        setFeedback({ type: "error", message: res.message });
        return;
      }
      setFileUrl(res.data.fileUrl);
      setFilePublicId(res.data.filePublicId ?? "");
      setFileSize(res.data.fileSize ?? "");
      setLastUpdated(res.data.lastUpdated);
      setAvailable(res.data.available);
      setFeedback({ type: "success", message: res.message });
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Resume Management
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Control active Curriculum Vitae PDF URL, Cloudinary asset linkage, alternate
            versions, and availability rendered on <code>/resume</code>. PDF binaries are
            never stored in PostgreSQL.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full border px-3 py-1 text-xs font-medium ${
              available
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300 light:text-emerald-800"
                : "border-amber-500/35 bg-amber-500/10 text-amber-200 light:text-amber-900"
            }`}
          >
            {available ? "Active on /resume" : "Temporarily Unavailable"}
          </span>

          {fileUrl && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowPreview((p) => !p)}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showPreview ? "Hide Preview" : "Preview PDF"}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                render={
                  <a href={fileUrl} target="_blank" rel="noopener noreferrer" />
                }
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open PDF</span>
              </Button>
            </>
          )}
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

      {showPreview && fileUrl && (
        <div className="glass-panel overflow-hidden rounded-2xl border border-border">
          <div className="border-b border-border/60 bg-muted/20 px-4 py-2 text-xs font-mono text-muted-foreground">
            Active Preview: {fileUrl}
          </div>
          <iframe
            src={fileUrl}
            className="h-[520px] w-full bg-background"
            title="Admin active resume preview"
          />
        </div>
      )}

      {/* Upload & Stored PDF Documents */}
      <section className="glass-panel rounded-2xl border border-border p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Upload or Switch Stored PDF
            </h3>
            <p className="text-xs text-muted-foreground">
              Upload new PDFs via the authenticated Cloudinary upload service (`raw` asset) or activate a
              tracked PDF from Media Library.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPickerOpen(true)}
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pick PDF from Media Library</span>
          </Button>
        </div>

        <form onSubmit={handleUploadResumePdf} className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-4">
          {!cloudinaryConfigured && (
            <p className="text-xs text-amber-200 light:text-amber-900">
              Cloudinary upload credentials are not configured on this server; PDF
              upload is disabled until configured. You can still register or update a
              validated PDF URL below.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
            <div className="space-y-1 sm:col-span-5">
              <Label htmlFor="resume-upload-file">Upload Resume PDF (max 3 MiB)</Label>
              <Input
                id="resume-upload-file"
                type="file"
                accept="application/pdf,.pdf"
                disabled={!cloudinaryConfigured || isUploadingPdf}
                onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <div className="space-y-1 sm:col-span-4">
              <Label htmlFor="resume-upload-alt">Document Label</Label>
              <Input
                id="resume-upload-alt"
                value={pdfAlt}
                onChange={(e) => setPdfAlt(e.target.value)}
                disabled={!cloudinaryConfigured || isUploadingPdf}
              />
            </div>
            <div className="sm:col-span-3">
              <Button
                type="submit"
                className="w-full"
                disabled={!cloudinaryConfigured || !pdfFile || isUploadingPdf}
              >
                {isUploadingPdf ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Upload &amp; Activate</span>
              </Button>
            </div>
          </div>
        </form>

        {resumeAssets.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
              Tracked Resume PDFs in Media Library ({resumeAssets.length})
            </p>
            <ul className="divide-y divide-border/60 rounded-xl border border-border/70">
              {resumeAssets.map((asset) => {
                const isActive =
                  (filePublicId && asset.publicId === filePublicId) ||
                  asset.secureUrl === fileUrl;
                return (
                  <li
                    key={asset.id}
                    className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex items-center gap-3">
                      <FileText className="h-5 w-5 shrink-0 text-[color:var(--cyan-accent)]" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs font-semibold text-foreground">
                          {asset.publicId}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {asset.alt || "PDF Document"} ·{" "}
                          {asset.bytes
                            ? `${Math.max(1, Math.round(asset.bytes / 1024))} KB`
                            : "Size unknown"}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {isActive ? (
                        <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300 light:text-emerald-800">
                          Active Resume
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={activatingId === asset.id}
                          onClick={() => handleActivateAsset(asset.id)}
                        >
                          {activatingId === asset.id && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          )}
                          <span>Set Active</span>
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {/* Resume Configuration Form */}
      <form onSubmit={handleSaveResume} className="glass-panel rounded-2xl border border-border p-6 space-y-5">
        <h3 className="text-base font-bold text-foreground">
          Active Resume Configuration &amp; Versions
        </h3>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="res-url">Active PDF URL or /path *</Label>
            <Input
              id="res-url"
              value={fileUrl}
              onChange={(e) => setFileUrl(e.target.value)}
              placeholder="/resume/resume.pdf or https://res.cloudinary.com/..."
              required
            />
            {fieldErrors.fileUrl && (
              <p className="text-xs text-destructive">{fieldErrors.fileUrl[0]}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="res-pubid">Cloudinary Public ID (optional)</Label>
            <Input
              id="res-pubid"
              value={filePublicId}
              onChange={(e) => setFilePublicId(e.target.value)}
              placeholder="portfolio/resume/cv"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="res-size">Display File Size</Label>
              <Input
                id="res-size"
                value={fileSize}
                onChange={(e) => setFileSize(e.target.value)}
                placeholder="240 KB"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="res-updated">Last Updated Label *</Label>
              <Input
                id="res-updated"
                value={lastUpdated}
                onChange={(e) => setLastUpdated(e.target.value)}
                placeholder="2026-11"
                required
              />
              {fieldErrors.lastUpdated && (
                <p className="text-xs text-destructive">{fieldErrors.lastUpdated[0]}</p>
              )}
            </div>
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={available}
            onChange={(e) => setAvailable(e.target.checked)}
            className="h-4 w-4 rounded border-border accent-primary"
          />
          <span>Enable PDF Download on public /resume page</span>
        </label>

        <StringListInput
          id="res-highlights"
          label="Resume Key Highlights (optional metadata)"
          items={highlights}
          onChange={setHighlights}
          placeholder="Add resume highlight summary..."
          maxItems={25}
          displayMode="rows"
        />

        {/* Versions */}
        <div className="space-y-2.5 border-t border-border/60 pt-4">
          <div className="flex items-center justify-between">
            <Label>Alternate Versions / Revisions ({versions.length}/12)</Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={versions.length >= 12}
              onClick={() =>
                setVersions((prev) => [
                  ...prev,
                  { label: "", locale: "en", url: "" },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Version</span>
            </Button>
          </div>
          {versions.map((ver, idx) => (
            <div
              key={idx}
              className="grid items-center gap-2 rounded-xl border border-border/60 bg-muted/15 p-3 sm:grid-cols-12"
            >
              <Input
                aria-label={`Version label ${idx + 1}`}
                value={ver.label}
                onChange={(e) =>
                  setVersions((prev) =>
                    prev.map((v, i) => (i === idx ? { ...v, label: e.target.value } : v)),
                  )
                }
                placeholder="Full-Stack Focus"
                className="sm:col-span-3"
              />
              <Input
                aria-label={`Version locale ${idx + 1}`}
                value={ver.locale}
                onChange={(e) =>
                  setVersions((prev) =>
                    prev.map((v, i) => (i === idx ? { ...v, locale: e.target.value } : v)),
                  )
                }
                placeholder="en"
                className="sm:col-span-2"
              />
              <Input
                aria-label={`Version URL ${idx + 1}`}
                value={ver.url}
                onChange={(e) =>
                  setVersions((prev) =>
                    prev.map((v, i) => (i === idx ? { ...v, url: e.target.value } : v)),
                  )
                }
                placeholder="https://... or /resume/alt.pdf"
                className="sm:col-span-4"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="sm:col-span-2"
                onClick={() => {
                  if (ver.url.trim()) {
                    setFileUrl(ver.url.trim());
                    setFilePublicId("");
                    if (ver.size) setFileSize(ver.size);
                  }
                }}
                title="Copy this version URL into the active resume slot"
              >
                Use Active
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() =>
                  setVersions((prev) => prev.filter((_, i) => i !== idx))
                }
                aria-label={`Remove version ${idx + 1}`}
                className="sm:col-span-1"
              >
                <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
              </Button>
            </div>
          ))}
        </div>

        <div className="flex justify-end border-t border-border/60 pt-4">
          <Button
            type="submit"
            disabled={isSaving}
            className="rounded-lg font-semibold text-[#030712] light:text-white"
            style={{ backgroundColor: "var(--cyan-accent)" }}
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isSaving ? "Saving..." : "Save Resume Settings"}</span>
          </Button>
        </div>
      </form>

      <MediaPickerDialog
        open={pickerOpen}
        title="Pick Resume PDF from Media Library"
        resourceType="raw"
        assets={libraryAssets}
        cloudinaryConfigured={cloudinaryConfigured}
        defaultEntityType="resume"
        defaultEntitySlug="cv"
        onAssetUploaded={(uploaded) => {
          setLibraryAssets((prev) => [uploaded, ...prev]);
          setResumeAssets((prev) => [
            {
              id: uploaded.id,
              publicId: uploaded.publicId,
              secureUrl: uploaded.secureUrl,
              format: uploaded.format,
              bytes: uploaded.bytes,
              alt: uploaded.alt,
              updatedAt: uploaded.updatedAt,
            },
            ...prev,
          ]);
        }}
        onSelect={(asset) => {
          setFileUrl(asset.secureUrl);
          setFilePublicId(asset.publicId);
          if (asset.bytes) {
            setFileSize(`${Math.max(1, Math.round(asset.bytes / 1024))} KB`);
          }
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
