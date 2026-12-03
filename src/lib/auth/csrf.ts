export interface ICsrfCheckResult {
  ok: true;
}

export interface ICsrfCheckFailure {
  ok: false;
  reason: string;
}

function normalizeOrigin(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === "null") return null;
  try {
    return new URL(trimmed).origin.toLowerCase();
  } catch {
    return null;
  }
}

function resolveExpectedOrigins(request: Request): Set<string> {
  const expected = new Set<string>();

  const requestOrigin = normalizeOrigin(request.url);
  if (requestOrigin) expected.add(requestOrigin);

  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.trim();
  if (host) {
    const protoHeader = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    if (protoHeader) {
      expected.add(`${protoHeader.toLowerCase()}://${host.toLowerCase()}`);
    } else {
      expected.add(`https://${host.toLowerCase()}`);
      expected.add(`http://${host.toLowerCase()}`);
    }
  }

  const configuredSiteUrl = normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL);
  if (configuredSiteUrl) expected.add(configuredSiteUrl);

  return expected;
}

export function verifySameOriginRequest(request: Request): ICsrfCheckResult | ICsrfCheckFailure {
  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    return { ok: false, reason: "Cross-site request blocked." };
  }

  const rawOrigin = request.headers.get("origin");
  if (rawOrigin !== null) {
    const parsedOrigin = normalizeOrigin(rawOrigin);
    if (!parsedOrigin) {
      return { ok: false, reason: "Missing or null request origin." };
    }
    const allowed = resolveExpectedOrigins(request);
    if (!allowed.has(parsedOrigin)) {
      return { ok: false, reason: "Request origin mismatch." };
    }
    return { ok: true };
  }

  const rawReferer = request.headers.get("referer");
  if (rawReferer !== null) {
    const refererOrigin = normalizeOrigin(rawReferer);
    if (!refererOrigin) {
      return { ok: false, reason: "Invalid referer header." };
    }
    const allowed = resolveExpectedOrigins(request);
    if (!allowed.has(refererOrigin)) {
      return { ok: false, reason: "Referer origin mismatch." };
    }
    return { ok: true };
  }

  return { ok: false, reason: "Missing request origin and referer." };
}
