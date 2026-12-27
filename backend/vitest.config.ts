import { defineConfig } from "vitest/config";

// Tests run against a throwaway PostgreSQL database, never the dev or prod one.
// These values win over backend/.env because dotenv does not override variables
// that are already set (an empty string counts as set, and means "no SMTP").
const testEnv = {
  NODE_ENV: "test",
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ??
    "postgresql://veridesk:veridesk@localhost:55432/veridesk_test",
  JWT_SECRET: "test-only-secret-that-is-at-least-32-characters",
  JWT_EXPIRES_IN: "1h",
  FRONTEND_URL: "http://localhost:5173",
  PUBLIC_APP_URL: "http://localhost:5173",
  CLOUDINARY_CLOUD_NAME: "test",
  CLOUDINARY_API_KEY: "test",
  CLOUDINARY_API_SECRET: "test",
  SMTP_HOST: "",
  MAIL_REDIRECT_TO: "",
  REDIS_URL: ""
};

export default defineConfig({
  test: {
    env: testEnv,
    globalSetup: ["./tests/globalSetup.ts"],
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000
  }
});
