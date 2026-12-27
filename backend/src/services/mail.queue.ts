import { Queue, Worker } from "bullmq";

import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";
import { createRedis } from "../lib/redis.js";
import {
  deliverMessage,
  markMailFailed,
  type MailAttachment
} from "./mail.delivery.js";

const QUEUE_NAME = "mail";

interface MailJob {
  messageId: string;
  attachments?: Array<{ filename: string; content: string; contentType?: string }>;
}

let queue: Queue<MailJob> | null = null;
let worker: Worker<MailJob> | null = null;

const getQueue = () => {
  if (!queue) {
    const connection = createRedis({ maxRetriesPerRequest: 1 });
    if (!connection) return null;
    queue = new Queue<MailJob>(QUEUE_NAME, { connection });
  }
  return queue;
};

/** Returns false when there is no queue, so the caller sends straight away. */
export const enqueueMail = async (
  messageId: string,
  attachments?: MailAttachment[]
) => {
  const target = getQueue();
  if (!target) return false;

  try {
    await target.add(
      "deliver",
      {
        messageId,
        attachments: attachments?.map((file) => ({
          ...file,
          content: file.content.toString("base64")
        }))
      },
      {
        attempts: 5,
        backoff: { type: "exponential", delay: env.MAIL_RETRY_DELAY_MS },
        removeOnComplete: true,
        removeOnFail: { count: 100 }
      }
    );
    return true;
  } catch (error) {
    logger.error({ err: error }, "mail queue unavailable, sending directly");
    return false;
  }
};

/** Safe to run in every instance: each job goes to exactly one worker. */
export const startMailWorker = () => {
  const connection = createRedis({ maxRetriesPerRequest: null });
  if (!connection || worker) return;

  worker = new Worker<MailJob>(
    QUEUE_NAME,
    async (job) => {
      await deliverMessage(
        job.data.messageId,
        job.data.attachments?.map((file) => ({
          ...file,
          content: Buffer.from(file.content, "base64")
        }))
      );
    },
    { connection, concurrency: 5 }
  );

  worker.on("failed", (job, error) => {
    if (!job) return;
    logger.warn({ err: error, attempt: job.attemptsMade }, "mail delivery failed");
    if (job.attemptsMade >= (job.opts.attempts ?? 1)) {
      void markMailFailed(job.data.messageId, error);
    }
  });
};

export const stopMailQueue = async () => {
  await worker?.close();
  await queue?.close();
  worker = null;
  queue = null;
};
