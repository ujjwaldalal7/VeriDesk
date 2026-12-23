import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import {
  renderEmailHtml,
  renderEmailText,
  type EmailContent
} from "../templates/email.template.js";
import { logger } from "../lib/logger.js";
import {
  deliverMessage,
  markMailFailed,
  type MailAttachment
} from "./mail.delivery.js";
import { enqueueMail } from "./mail.queue.js";

export const isSmtpConfigured = () => Boolean(env.SMTP_HOST);

interface SendMailParams {
  tenantId: string;
  to: string;
  kind: string;
  subject: string;
  content: EmailContent;
  /** Delivered only over SMTP; the Mailbox notes the file name in the body. */
  attachments?: MailAttachment[];
}

/**
 * Every email is stored in the tenant Mailbox first, so it can always be
 * viewed in-app. If SMTP is configured it is additionally delivered: through
 * the retrying queue when Redis is available, otherwise straight away. This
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

  // QUEUED is only reported to the caller; the stored row changes when sent.
  if (await enqueueMail(message.id, attachments)) {
    return { ...message, status: "QUEUED" as const };
  }

  try {
    return await deliverMessage(message.id, attachments);
  } catch (error) {
    logger.error({ err: error }, "mail delivery failed");
    return await markMailFailed(message.id, error);
  }
};

export const buildAppUrl = (path: string) =>
  `${env.PUBLIC_APP_URL.replace(/\/$/, "")}${path}`;
