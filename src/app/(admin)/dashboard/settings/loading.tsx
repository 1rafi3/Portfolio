export default function GlobalSiteSettingsLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading global site settings">
      <div className="h-10 w-64 animate-pulse rounded-xl bg-muted/50" />
      <div className="h-72 animate-pulse rounded-2xl bg-muted/30" />
      <div className="h-72 animate-pulse rounded-2xl bg-muted/30" />
    </div>
  );
}
