import { randomUUID } from "node:crypto";
import { pinoHttp } from "pino-http";

import { logger, maskUrl } from "../lib/logger.js";

/** One JSON line per request. Headers and bodies are deliberately left out. */
export const requestLogger = pinoHttp({
  logger,
  genReqId: (_req, res) => {
    const id = randomUUID();
    res.setHeader("X-Request-Id", id);
    return id;
  },
  autoLogging: { ignore: (req) => Boolean(req.url?.startsWith("/health")) },
  serializers: {
    req: (req: { id: string; method: string; url: string }) => ({
      id: req.id,
      method: req.method,
      url: maskUrl(req.url)
    }),
    res: (res: { statusCode: number }) => ({ status: res.statusCode })
  }
});
