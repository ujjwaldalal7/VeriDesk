import { Redis, type RedisOptions } from "ioredis";

import { env } from "../config/env.js";
import { logger } from "./logger.js";

// Redis is optional. Without REDIS_URL, emails are sent inside the request and
// rate limits are counted per process.
export const createRedis = (options: RedisOptions = {}) => {
  if (!env.REDIS_URL) return null;
  const client = new Redis(env.REDIS_URL, options);
  client.on("error", (error) => logger.error({ err: error }, "redis error"));
  return client;
};
