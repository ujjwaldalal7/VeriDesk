import type { Request, Response } from "express";

import { prisma } from "../lib/prisma.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getRequiredParam } from "../utils/requestParams.js";
import type { AuthRequest } from "../types/auth.js";
import { isSmtpConfigured } from "../services/mail.service.js";
import { env } from "../config/env.js";

export const listMail = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;

  const messages = await prisma.emailMessage.findMany({
    where: { tenantId: auth.tenantId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      kind: true,
      toEmail: true,
      subject: true,
      link: true,
      status: true,
      provider: true,
      error: true,
      createdAt: true,
      sentAt: true,
      readAt: true
    }
  });

  res.json({
    success: true,
    data: {
      messages,
      delivery: {
        mode: isSmtpConfigured() ? "smtp" : "outbox",
        redirectTo: env.MAIL_REDIRECT_TO ?? null
      }
    }
  });
});

export const getMail = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");

  const message = await prisma.emailMessage.findFirst({
    where: { id, tenantId: auth.tenantId }
  });

  if (!message) {
    throw new ApiError(404, "Email not found");
  }

  if (!message.readAt) {
    await prisma.emailMessage.update({
      where: { id },
      data: { readAt: new Date() }
    });
  }

  res.json({ success: true, data: message });
});
