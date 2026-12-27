import { afterAll, describe, expect, it } from "vitest";

import { maskUrl } from "../src/lib/logger.js";
import { api, prisma } from "./helpers.js";

afterAll(() => prisma.$disconnect());

describe("login rate limit", () => {
  it("blocks repeated wrong passwords for one account only", async () => {
    const attempt = (email: string) =>
      api().post("/auth/login").send({ email, password: "wrong-password" });

    for (let i = 0; i < 10; i += 1) {
      await attempt("target@example.test").expect(401);
    }

    await attempt("target@example.test").expect(429);
    await attempt("someone-else@example.test").expect(401);
  });
});

describe("request logs", () => {
  it("hides the secret token in public links", () => {
    expect(maskUrl("/api/v1/offers/abc123secret/accept")).toBe("/api/v1/offers/[token]/accept");
    expect(maskUrl("/api/v1/onboarding/complete/abc123secret")).toBe("/api/v1/onboarding/complete/[token]");
    expect(maskUrl("/api/v1/employees?page=2")).toBe("/api/v1/employees?page=2");
  });
});
