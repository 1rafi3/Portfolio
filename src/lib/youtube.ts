const YOUTUBE_WATCH_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
]);
const YOUTUBE_EMBED_HOSTS = new Set([
  ...YOUTUBE_WATCH_HOSTS,
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);
const YOUTUBE_VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

export function extractYouTubeVideoId(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port
  ) {
    return null;
  }

  const host = url.hostname.toLowerCase();
  let videoId: string | null = null;

  if (host === "youtu.be") {
    const path = url.pathname.match(/^\/([A-Za-z0-9_-]{11})\/?$/);
    videoId = path?.[1] ?? null;
  } else if (YOUTUBE_WATCH_HOSTS.has(host) && /^\/watch\/?$/.test(url.pathname)) {
    videoId = url.searchParams.get("v");
  } else if (YOUTUBE_EMBED_HOSTS.has(host)) {
    const path = url.pathname.match(/^\/embed\/([A-Za-z0-9_-]{11})\/?$/);
    videoId = path?.[1] ?? null;
  }

  return videoId && YOUTUBE_VIDEO_ID_REGEX.test(videoId) ? videoId : null;
}

export function normalizeYouTubeVideoUrl(value: string): string | null {
  const videoId = extractYouTubeVideoId(value);
  return videoId ? `https://www.youtube.com/watch?v=${videoId}` : null;
}
