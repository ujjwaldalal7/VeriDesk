import nodemailer, { type Transporter } from "nodemailer";

import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import {
  renderEmailHtml,
  renderEmailText,
  type EmailContent
} from "../templates/email.template.js";

let transporter: Transporter | null = null;

export const isSmtpConfigured = () => Boolean(env.SMTP_HOST);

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

interface SendMailParams {
  tenantId: string;
  to: string;
  kind: string;
  subject: string;
  content: EmailContent;
  /** Delivered only over SMTP; the Mailbox notes the file name in the body. */
  attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
}

/**
 * Every email is stored in the tenant Mailbox first, so it can always be
 * viewed in-app. If SMTP is configured it is additionally delivered. This
 * function never throws: a mail failure must not break the business action
 * that triggered it.
 */
export const sendMail = async ({
  tenantId,
  to,
  kind,
  subject,
  content,
  attachments
}: SendMailParams) => {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      name: true,
      logoUrl: true,
      primaryColor: true,
      footerAddress: true
    }
  });

  const brand = tenant ?? { name: "VeriDesk" };
  const html = renderEmailHtml(brand, content);
  const text = renderEmailText(content);

  const message = await prisma.emailMessage.create({
    data: {
      tenantId,
      kind,
      toEmail: to,
      subject,
      html,
      text,
      link: content.ctaUrl,
      status: "CAPTURED",
      provider: isSmtpConfigured() ? "smtp" : "outbox"
    }
  });

  if (!isSmtpConfigured()) {
    return message;
  }

  try {
    const redirected = env.MAIL_REDIRECT_TO;
    const banner = redirected
      ? `<div style="background:#fef3c7;color:#92400e;padding:10px 16px;font:13px Arial,sans-serif;">Demo mode: this email was intended for <b>${to}</b></div>`
      : "";

    await getTransporter().sendMail({
      from: env.MAIL_FROM,
      to: redirected ?? to,
      subject: redirected ? `[to: ${to}] ${subject}` : subject,
      html: banner + html,
      text,
      attachments
    });

    return await prisma.emailMessage.update({
      where: { id: message.id },
      data: { status: "SENT", sentAt: new Date() }
    });
  } catch (error) {
    console.error("[mail] delivery failed:", error);

    return await prisma.emailMessage.update({
      where: { id: message.id },
      data: {
        status: "FAILED",
        error:
          error instanceof Error
            ? error.message.slice(0, 500)
            : "Unknown mail error"
      }
    });
  }
};

export const buildAppUrl = (path: string) =>
  `${env.PUBLIC_APP_URL.replace(/\/$/, "")}${path}`;
