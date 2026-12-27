import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_EXPIRES_IN: z.string().default("365d"),
  FRONTEND_URL: z.string().url().default(""),
  PUBLIC_APP_URL: z.string().url().default(""),
  CLOUDINARY_CLOUD_NAME: z.string().min(1),
  CLOUDINARY_API_KEY: z.string().min(1),
  CLOUDINARY_API_SECRET: z.string().min(1),

  // Email. With no SMTP_HOST every email is captured in the in-app Mailbox
  // (ideal for demos). With SMTP_HOST set, mail is also delivered for real.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_SECURE: z.enum(["true", "false"]).default("false"),
  MAIL_FROM: z.string().default("VeriDesk <no-reply@veridesk.local>"),
  // Demo helper: deliver every real email to this single inbox instead of
  // the actual recipient (the original recipient is shown in the email).
  MAIL_REDIRECT_TO: z.string().email().optional(),

  // Optional. Enables the email queue with retries and shared rate limits.
  REDIS_URL: z.string().url().optional(),
  MAIL_RETRY_DELAY_MS: z.coerce.number().int().positive().default(5000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug"]).default("info")
});

// A blank value (e.g. "SMTP_HOST=" copied from .env.example) means "not set".
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([, value]) => value !== "")
);

export const env = envSchema.parse(cleanEnv);