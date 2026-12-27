import nodemailer, { type Transporter } from "nodemailer";

import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";

export interface MailAttachment {
  filename: string;
  content: Buffer;
  contentType?: string;
}

let transporter: Transporter | null = null;

const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE === "true",
      auth:
        env.SMTP_USER && env.SMTP_PASS
          ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
          : undefined
    });
  }

  return transporter;
};

/** Sends one stored Mailbox message over SMTP and marks it SENT. Throws on failure. */
export const deliverMessage = async (
  messageId: string,
  attachments?: MailAttachment[]
) => {
  const message = await prisma.emailMessage.findUniqueOrThrow({
    where: { id: messageId }
  });
  const to = message.toEmail;
  const redirected = env.MAIL_REDIRECT_TO;
  const banner = redirected
    ? `<div style="background:#fef3c7;color:#92400e;padding:10px 16px;font:13px Arial,sans-serif;">Demo mode: this email was intended for <b>${to}</b></div>`
    : "";

  await getTransporter().sendMail({
    from: env.MAIL_FROM,
    to: redirected ?? to,
    subject: redirected ? `[to: ${to}] ${message.subject}` : message.subject,
    html: banner + message.html,
    text: message.text,
    attachments
  });

  return prisma.emailMessage.update({
    where: { id: messageId },
    data: { status: "SENT", sentAt: new Date(), error: null }
  });
};

export const markMailFailed = (messageId: string, error: unknown) =>
  prisma.emailMessage.update({
    where: { id: messageId },
    data: {
      status: "FAILED",
      error: error instanceof Error ? error.message.slice(0, 500) : "Unknown mail error"
    }
  });
