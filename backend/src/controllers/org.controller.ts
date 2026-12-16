import type { Request, Response } from "express";

import { prisma } from "../lib/prisma.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import type { AuthRequest } from "../types/auth.js";

/**
 * Reporting lines come from manager assignments: an employee reports to the
 * Employee record of their (first) assigned manager. Only directory-level
 * fields are exposed, never salary or personal data.
 */
export const orgChart = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;

  const employees = await prisma.employee.findMany({
    where: {
      tenantId: auth.tenantId,
      status: { in: ["ACTIVE", "ONBOARDING", "RESIGNED"] }
    },
    select: {
      id: true,
      userId: true,
      firstName: true,
      lastName: true,
      designation: true,
      department: true,
      status: true,
      managerAssignments: {
        orderBy: { createdAt: "asc" },
        take: 1,
        select: { managerId: true }
      }
    },
    orderBy: { firstName: "asc" }
  });

  const employeeByUser = new Map(
    employees.filter((e) => e.userId).map((e) => [e.userId!, e.id])
  );

  const nodes = employees.map((e) => {
    const managerUserId = e.managerAssignments[0]?.managerId;
    const managerId = managerUserId ? (employeeByUser.get(managerUserId) ?? null) : null;

    return {
      id: e.id,
      name: `${e.firstName} ${e.lastName}`,
      designation: e.designation,
      department: e.department,
      status: e.status,
      managerId: managerId === e.id ? null : managerId,
      isMe: e.userId === auth.userId
    };
  });

  res.json({ success: true, data: nodes });
});
