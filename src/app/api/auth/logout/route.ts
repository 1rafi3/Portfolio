import { NextResponse } from "next/server";

import { verifySameOriginRequest } from "@/lib/auth/csrf";
import { clearAdminSession } from "@/lib/auth/session";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
} as const;

export async function POST(request: Request) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json(
      { code: "CSRF_REJECTED", message: "Forbidden request origin." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await clearAdminSession();
    return NextResponse.json({ ok: true }, { status: 200, headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("Admin logout error:", err instanceof Error ? err.message : "Unexpected error");
    return NextResponse.json(
      { code: "INTERNAL_ERROR", message: "Logout failed." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
