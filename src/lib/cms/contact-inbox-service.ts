import "server-only";

import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import { z } from "zod";

import type { TPortfolioDatabase } from "@/db";
import { contactMessages, type ContactMessageStatus } from "@/db/schema";
import { CmsError } from "./errors";

export const CONTACT_MESSAGE_STATUSES = [
  "unread",
  "read",
  "replied",
  "archived",
  "spam",
] as const satisfies readonly ContactMessageStatus[];

const contactMessageStatusSchema = z.enum(CONTACT_MESSAGE_STATUSES);
const contactMessageIdSchema = z.number().int().positive();
const contactInboxFilterSchema = z.object({
  q: z.string().trim().max(120).default(""),
  status: z.enum(["all", ...CONTACT_MESSAGE_STATUSES]).default("all"),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});

export type IContactInboxFilter = z.infer<typeof contactInboxFilterSchema>;

export interface IAdminContactMessageSummary {
  id: number;
  name: string;
  email: string;
  subject: string;
  excerpt: string;
  status: ContactMessageStatus;
  createdAt: string;
}

export interface IAdminContactMessage {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: ContactMessageStatus;
  createdAt: string;
}

export interface IAdminContactMessageList {
  messages: IAdminContactMessageSummary[];
  total: number;
  page: number;
  pageSize: number;
  filters: IContactInboxFilter;
}

const CONTACT_INBOX_PAGE_SIZE = 20;

function parseId(rawId: unknown): number {
  const parsed = contactMessageIdSchema.safeParse(rawId);
  if (!parsed.success) {
    throw new CmsError("VALIDATION_ERROR", "Invalid contact message ID.", 400);
  }
  return parsed.data;
}

export function parseContactInboxFilter(rawFilter: unknown): IContactInboxFilter {
  const parsed = contactInboxFilterSchema.safeParse(rawFilter);
  if (!parsed.success) {
    throw new CmsError("VALIDATION_ERROR", "Invalid inbox search or filter.", 400);
  }
  return parsed.data;
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function listAdminContactMessages(
  db: TPortfolioDatabase,
  rawFilter: unknown = {},
): Promise<IAdminContactMessageList> {
  const filters = parseContactInboxFilter(rawFilter);
  const conditions = [];

  if (filters.status !== "all") {
    conditions.push(eq(contactMessages.status, filters.status));
  }
  if (filters.q) {
    const pattern = `%${escapeLikePattern(filters.q)}%`;
    const searchCondition = or(
      ilike(contactMessages.name, pattern),
      ilike(contactMessages.email, pattern),
      ilike(contactMessages.subject, pattern),
      ilike(contactMessages.message, pattern),
    );
    if (searchCondition) conditions.push(searchCondition);
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (filters.page - 1) * CONTACT_INBOX_PAGE_SIZE;
  const [rows, [countRow]] = await Promise.all([
    db
      .select({
        id: contactMessages.id,
        name: contactMessages.name,
        email: contactMessages.email,
        subject: contactMessages.subject,
        message: contactMessages.message,
        status: contactMessages.status,
        createdAt: contactMessages.createdAt,
      })
      .from(contactMessages)
      .where(where)
      .orderBy(desc(contactMessages.createdAt), desc(contactMessages.id))
      .limit(CONTACT_INBOX_PAGE_SIZE)
      .offset(offset),
    db.select({ value: count() }).from(contactMessages).where(where),
  ]);
  if (!countRow) {
    throw new Error("Unable to count contact messages.");
  }

  return {
    messages: rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      subject: row.subject,
      excerpt: row.message.slice(0, 180),
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    })),
    total: countRow.value,
    page: filters.page,
    pageSize: CONTACT_INBOX_PAGE_SIZE,
    filters,
  };
}

export async function getAdminContactMessage(
  db: TPortfolioDatabase,
  rawId: unknown,
): Promise<IAdminContactMessage | null> {
  const id = parseId(rawId);
  const [row] = await db
    .select({
      id: contactMessages.id,
      name: contactMessages.name,
      email: contactMessages.email,
      subject: contactMessages.subject,
      message: contactMessages.message,
      status: contactMessages.status,
      createdAt: contactMessages.createdAt,
    })
    .from(contactMessages)
    .where(eq(contactMessages.id, id))
    .limit(1);

  return row
    ? {
        ...row,
        createdAt: row.createdAt.toISOString(),
      }
    : null;
}

export async function updateContactMessageStatus(
  db: TPortfolioDatabase,
  rawId: unknown,
  rawStatus: unknown,
): Promise<{ id: number; status: ContactMessageStatus }> {
  const id = parseId(rawId);
  const parsedStatus = contactMessageStatusSchema.safeParse(rawStatus);
  if (!parsedStatus.success) {
    throw new CmsError("VALIDATION_ERROR", "Invalid contact message status.", 400);
  }

  const [updated] = await db
    .update(contactMessages)
    .set({ status: parsedStatus.data })
    .where(eq(contactMessages.id, id))
    .returning({ id: contactMessages.id, status: contactMessages.status });

  if (!updated) {
    throw new CmsError("NOT_FOUND", "Contact message was not found.", 404);
  }
  return updated;
}

export async function deleteContactMessage(
  db: TPortfolioDatabase,
  rawId: unknown,
): Promise<{ deletedId: number }> {
  const id = parseId(rawId);
  const [deleted] = await db
    .delete(contactMessages)
    .where(eq(contactMessages.id, id))
    .returning({ id: contactMessages.id });

  if (!deleted) {
    throw new CmsError("NOT_FOUND", "Contact message was not found.", 404);
  }
  return { deletedId: deleted.id };
}
