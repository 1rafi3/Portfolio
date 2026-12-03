import { z } from "zod";

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, "Enter your email or username")
    .max(254, "Identifier must be at most 254 characters")
    .transform((value) => value.toLowerCase()),
  password: z
    .string()
    .min(1, "Password is required")
    .max(256, "Password must be at most 256 characters"),
});

export const bootstrapAdminSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("A valid ADMIN_EMAIL is required")
    .max(254, "ADMIN_EMAIL must be at most 254 characters"),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "ADMIN_USERNAME must be at least 3 characters")
    .max(32, "ADMIN_USERNAME must be at most 32 characters")
    .regex(
      /^[a-z0-9._-]+$/,
      "ADMIN_USERNAME may only contain lowercase letters, numbers, '.', '_' or '-'",
    ),
  name: z
    .string()
    .trim()
    .min(2, "ADMIN_NAME must be at least 2 characters")
    .max(100, "ADMIN_NAME must be at most 100 characters"),
  password: z
    .string()
    .min(12, "ADMIN_PASSWORD must be at least 12 characters")
    .max(128, "ADMIN_PASSWORD must be at most 128 characters")
    .refine(
      (pwd) => /[A-Za-z]/.test(pwd) && /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pwd),
      "ADMIN_PASSWORD must contain letters and at least one number or symbol",
    ),
});

export type TLoginInput = z.infer<typeof loginSchema>;
export type TBootstrapAdminInput = z.infer<typeof bootstrapAdminSchema>;
