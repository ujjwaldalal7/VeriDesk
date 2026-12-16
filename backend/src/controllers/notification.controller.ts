import type { Request, Response } from "express";

import { prisma } from "../lib/prisma.js";
import type { AuthRequest } from "../types/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getRequiredParam } from "../utils/requestParams.js";

export const listNotifications = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;

  const [items, unread] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: auth.userId },
      orderBy: { createdAt: "desc" },
      take: 30
    }),
    prisma.notification.count({ where: { userId: auth.userId, readAt: null } })
  ]);

  res.json({ success: true, data: { items, unread } });
});

export const markRead = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");

  await prisma.notification.updateMany({
    where: { id, userId: auth.userId, readAt: null },
    data: { readAt: new Date() }
  });

  res.json({ success: true });
});

export const markAllRead = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;

  await prisma.notification.updateMany({
    where: { userId: auth.userId, readAt: null },
    data: { readAt: new Date() }
  });

  res.json({ success: true });
});
