import type { Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";

interface NotificationPayload {
  tenantId: string;
  title: string;
  body?: string;
  link?: string;
  kind?: string;
}

/** Fire-and-forget safe: notification problems never break a business action. */
export const notifyUsers = async (
  userIds: string[],
  payload: NotificationPayload
) => {
  const unique = [...new Set(userIds)].filter(Boolean);
  if (unique.length === 0) return;

  try {
    await prisma.notification.createMany({
      data: unique.map((userId) => ({
        userId,
        tenantId: payload.tenantId,
        title: payload.title,
        body: payload.body,
        link: payload.link,
        kind: payload.kind ?? "INFO"
      }))
    });
  } catch (error) {
    console.error("[notify] failed:", error);
  }
};

export const notifyRoles = async (
  tenantId: string,
  roles: Role[],
  payload: Omit<NotificationPayload, "tenantId">
) => {
  const users = await prisma.user.findMany({
    where: { tenantId, role: { in: roles }, isActive: true },
    select: { id: true }
  });

  await notifyUsers(
    users.map((u) => u.id),
    { ...payload, tenantId }
  );
};

export const managersOfEmployee = async (employeeId: string) => {
  const assignments = await prisma.managerAssignment.findMany({
    where: { employeeId, manager: { isActive: true } },
    select: { managerId: true }
  });

  return assignments.map((a) => a.managerId);
};
