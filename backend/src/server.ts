import { app } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { startMailWorker, stopMailQueue } from "./services/mail.queue.js";
import { prisma } from "./lib/prisma.js";
import { closePdfBrowser } from "./services/pdf.service.js";

const server = app.listen(env.PORT, () => {
  logger.info(`VeriDesk API running on http://localhost:${env.PORT}`);
  startMailWorker();
});

const shutdown = async (signal: string) => {
  logger.info(`${signal} received. Shutting down...`);
  server.close(async () => {
    await stopMailQueue();
    await closePdfBrowser();
    await prisma.$disconnect();
    process.exit(0);
  });
};

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
