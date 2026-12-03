import { z } from "zod";

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const URL_PATTERN_RE = /\bhttps?:\/\/\S+/gi;
const MAX_URLS_IN_MESSAGE = 3;

function hasControlChars(value: string): boolean {
  return CONTROL_CHARS_RE.test(value);
}

function countUrls(value: string): number {
  const matches = value.match(URL_PATTERN_RE);
  return matches ? matches.length : 0;
}

export const contactFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name must be at most 100 characters")
    .refine((v) => !hasControlChars(v), "Name contains invalid characters")
    .refine((v) => countUrls(v) === 0, "Name cannot contain links"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address")
    .max(254, "Email must be at most 254 characters")
    .refine((v) => !hasControlChars(v), "Email contains invalid characters"),
  subject: z
    .string()
    .trim()
    .min(3, "Subject must be at least 3 characters")
    .max(160, "Subject must be at most 160 characters")
    .refine((v) => !hasControlChars(v), "Subject contains invalid characters")
    .refine((v) => countUrls(v) === 0, "Subject cannot contain links"),
  message: z
    .string()
    .trim()
    .min(10, "Message must be at least 10 characters")
    .max(4000, "Message must be at most 4000 characters")
    .refine((v) => !hasControlChars(v), "Message contains invalid characters")
    .refine(
      (v) => countUrls(v) <= MAX_URLS_IN_MESSAGE,
      `Message cannot contain more than ${MAX_URLS_IN_MESSAGE} links`,
    ),
});

export const contactApiPayloadSchema = contactFormSchema.extend({
  website: z.string().max(200).optional(),
  formStartedAt: z.number().int().positive().optional(),
});

export type TContactFormValues = z.infer<typeof contactFormSchema>;
export type TContactApiPayload = z.infer<typeof contactApiPayloadSchema>;
