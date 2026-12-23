import { afterAll, describe, expect, it, vi } from "vitest";

// Needs a real Redis: TEST_REDIS_URL=redis://localhost:56379 npm test
const redisUrl = process.env.TEST_REDIS_URL;

const send = vi.fn();
vi.mock("nodemailer", () => ({
  default: { createTransport: () => ({ sendMail: send }) }
}));

describe.skipIf(!redisUrl)("email queue", () => {
  let close: () => Promise<unknown> = async () => undefined;
  afterAll(() => close());

  it("retries a failed delivery until it succeeds", async () => {
    vi.stubEnv("REDIS_URL", redisUrl!);
    vi.stubEnv("SMTP_HOST", "smtp.example.test");
    vi.stubEnv("MAIL_RETRY_DELAY_MS", "100");
    vi.resetModules();

    const { createOrg, prisma } = await import("./helpers.js");
    const { sendMail } = await import("../src/services/mail.service.js");
    const queue = await import("../src/services/mail.queue.js");
    close = async () => {
      await queue.stopMailQueue();
      await prisma.$disconnect();
    };

    send.mockRejectedValueOnce(new Error("SMTP is down")).mockResolvedValue({});
    const org = await createOrg();
    queue.startMailWorker();

    const result = await sendMail({
      tenantId: org.tenant.id,
      to: "new-joiner@example.test",
      kind: "TEST",
      subject: "Welcome",
      content: { heading: "Hello", paragraphs: ["Welcome aboard"] }
    });
    expect(result.status).toBe("QUEUED");

    await vi.waitFor(
      async () => {
        const stored = await prisma.emailMessage.findUniqueOrThrow({ where: { id: result.id } });
        expect(stored.status).toBe("SENT");
      },
      { timeout: 15_000, interval: 100 }
    );
    expect(send).toHaveBeenCalledTimes(2);
  });
});
