import { NextResponse } from "next/server";

import { requireAdminApiSession } from "@/lib/auth/session";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
} as const;

export async function GET() {
  const auth = await requireAdminApiSession({ rotateIfDue: true });
  if (!auth.ok) {
    return NextResponse.json(
      { authenticated: false, code: auth.code, message: auth.message },
      { status: auth.status, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      admin: {
        id: auth.admin.id,
        email: auth.admin.email,
        username: auth.admin.username,
        name: auth.admin.name,
        role: auth.admin.role,
        sessionExpiresAt: auth.admin.sessionExpiresAt.toISOString(),
        lastLoginAt: auth.admin.lastLoginAt?.toISOString() ?? null,
      },
    },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
