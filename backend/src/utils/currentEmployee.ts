import { prisma } from "../lib/prisma.js";
import type { AuthPayload } from "../types/auth.js";
import { ApiError } from "./apiError.js";

/** The Employee record linked to the logged-in user (if any). */
export const findMyEmployee = (auth: AuthPayload) =>
  prisma.employee.findFirst({
    where: { userId: auth.userId, tenantId: auth.tenantId }
  });

export const requireMyEmployee = async (auth: AuthPayload) => {
  const employee = await findMyEmployee(auth);

  if (!employee) {
    throw new ApiError(
      403,
      "Your account is not linked to an employee profile"
    );
  }

  return employee;
};

/** Employee ids a user is allowed to see in lists (null = everyone). */
export const visibleEmployeeIds = async (
  auth: AuthPayload
): Promise<string[] | null> => {
  if (auth.role === "SUPER_ADMIN" || auth.role === "HR_ADMIN") return null;

  if (auth.role === "MANAGER") {
    const rows = await prisma.managerAssignment.findMany({
      where: { managerId: auth.userId },
      select: { employeeId: true }
    });
    return rows.map((r) => r.employeeId);
  }

  const mine = await findMyEmployee(auth);
  return mine ? [mine.id] : [];
};
