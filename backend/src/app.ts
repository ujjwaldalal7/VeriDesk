import express from "express";
import cors from "cors";
import helmet from "helmet";
import routes from "./routes/index.js";
import { env } from "./config/env.js";
import { prisma } from "./lib/prisma.js";
import { requestLogger } from "./middlewares/requestLogger.js";
import { notFound } from "./middlewares/notFound.js";
import { errorHandler } from "./middlewares/error.js";

export const app = express();

app.set("trust proxy", 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
  })
);

app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true
  })
);

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

app.get("/health", (_req, res) => {
  res.json({
    success: true,
    service: "VeriDesk Backend",
    status: "healthy",
    timestamp: new Date().toISOString()
  });
});

// Readiness: fails when the database is unreachable (used by Docker and deploys).
app.get("/health/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ success: true, database: "up" });
  } catch {
    res.status(503).json({ success: false, database: "down" });
  }
});

app.use("/api/v1", routes);

app.use(notFound);
app.use(errorHandler);
