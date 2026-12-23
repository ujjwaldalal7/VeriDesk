import { ipKeyGenerator, rateLimit, type Options } from "express-rate-limit";
import { RedisStore, type RedisReply } from "rate-limit-redis";

import { createRedis } from "../lib/redis.js";

// With Redis the counters are shared by every backend instance.
const redis = createRedis({ maxRetriesPerRequest: 1 });

const limiter = (name: string, options: Partial<Options>) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    // A Redis outage must not stop people signing in.
    passOnStoreError: true,
    message: { success: false, message: "Too many attempts. Please try again later." },
    ...(redis
      ? {
          store: new RedisStore({
            prefix: `rl:${name}:`,
            sendCommand: (command: string, ...args: string[]) =>
              redis.call(command, ...args) as Promise<RedisReply>
          })
        }
      : {}),
    ...options
  });

/** Failed logins only, counted per address and account. */
export const loginLimiter = limiter("login", {
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) =>
    `${ipKeyGenerator(req.ip ?? "")}:${String(req.body?.email ?? "").toLowerCase()}`
});

export const registerLimiter = limiter("register", {
  windowMs: 60 * 60 * 1000,
  limit: 5
});

/** Pages reached with a link token or document hash, without signing in. */
export const publicLinkLimiter = limiter("public", { limit: 60 });
