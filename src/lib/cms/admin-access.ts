import type { AdminRole } from "@/db/schema";
import { CmsError } from "./errors";

export function canManageInboxAndSettings(role: AdminRole): boolean {
  return role === "owner" || role === "admin";
}

export function assertInboxAndSettingsAccess(role: AdminRole): void {
  if (!canManageInboxAndSettings(role)) {
    throw new CmsError(
      "FORBIDDEN",
      "You do not have permission to manage inbox or site settings.",
      403,
    );
  }
}
