export default function ContactInboxLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading contact inbox">
      <div className="h-10 w-56 animate-pulse rounded-xl bg-muted/50" />
      <div className="h-16 animate-pulse rounded-2xl bg-muted/30" />
      <div className="h-28 animate-pulse rounded-2xl bg-muted/30" />
      <div className="h-28 animate-pulse rounded-2xl bg-muted/30" />
    </div>
  );
}
