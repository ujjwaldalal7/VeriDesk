import { pino } from "pino";

import { env } from "../config/env.js";

export const logger = pino({
  level: env.NODE_ENV === "test" ? "silent" : env.LOG_LEVEL
});

/** Offer and onboarding links carry secret tokens that must not be logged. */
export const maskUrl = (url: string) =>
  url.replace(/(\/(?:offers|onboarding\/(?:validate|complete))\/)[^/?]+/, "$1[token]");
