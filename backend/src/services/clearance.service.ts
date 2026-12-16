import type { ClearanceDept } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import type { AuthPayload } from "../types/auth.js";
import { notifyRoles, notifyUsers } from "./notification.service.js";

export const CLEARANCE_DEPARTMENTS: ClearanceDept[] = ["IT", "FINANCE", "HR"];

/**
 * Users who may decide a department's clearance.
 * - Designated approvers, when the tenant configured any for the department
 * - otherwise HR admins (the original behaviour, so nothing breaks)
 * SUPER_ADMIN can always act and is handled by the callers.
 */
export const designatedApprovers = async (
  tenantId: string,
  department: ClearanceDept
) => {
  const rows = await prisma.clearanceApprover.findMany({
    where: { tenantId, department, user: { isActive: true } },
    select: { userId: true }
  });
  return rows.map((row) => row.userId);
};

export const canClearDepartment = async (
  auth: AuthPayload,
  department: ClearanceDept
) => {
  if (auth.role === "SUPER_ADMIN") return true;

  const designated = await designatedApprovers(auth.tenantId, department);
  if (designated.length > 0) return designated.includes(auth.userId);

  return auth.role === "HR_ADMIN";
};

/** Departments the user can currently clear. */
export const departmentsFor = async (auth: AuthPayload) => {
  const result: ClearanceDept[] = [];
  for (const department of CLEARANCE_DEPARTMENTS) {
    if (await canClearDepartment(auth, department)) result.push(department);
  }
  return result;
};

export const isAnyApprover = async (auth: AuthPayload) => {
  if (auth.role === "SUPER_ADMIN" || auth.role === "HR_ADMIN") return true;
  const count = await prisma.clearanceApprover.count({
    where: { tenantId: auth.tenantId, userId: auth.userId }
  });
  return count > 0;
};

/**
 * Reasons a department cannot sign off yet (null = nothing blocking).
 * IT cannot clear while company assets are still with the employee, and
 * Finance cannot clear while approved expenses remain unpaid.
 */
export const clearanceBlocker = async (
  employeeId: string,
  department: ClearanceDept
): Promise<string | null> => {
  if (department === "IT") {
    const open = await prisma.assetAssignment.findMany({
      where: { employeeId, returnedAt: null },
      include: { asset: { select: { tag: true, name: true } } }
    });
    if (open.length > 0) {
      const list = open
        .slice(0, 3)
        .map((row) => `${row.asset.name} (${row.asset.tag})`)
        .join(", ");
      const more = open.length > 3 ? ` and ${open.length - 3} more` : "";
      return `${open.length} asset(s) not returned yet: ${list}${more}`;
    }
  }

  if (department === "FINANCE") {
    const unpaid = await prisma.expenseClaim.count({
      where: { employeeId, status: "APPROVED" }
    });
    if (unpaid > 0) {
      return `${unpaid} approved expense claim(s) are still unpaid`;
    }
  }

  return null;
};

/** Tell each department's approvers that an exit needs their sign-off. */
export const notifyClearanceApprovers = async (
  tenantId: string,
  employeeName: string
) => {
  for (const department of CLEARANCE_DEPARTMENTS) {
    const designated = await designatedApprovers(tenantId, department);
    const payload = {
      title: `${department} clearance needed`,
      body: `${employeeName} has resigned. Please review the ${department} clearance.`,
      link: "/clearances",
      kind: "APPROVAL"
    };

    if (designated.length > 0) {
      await notifyUsers(designated, { ...payload, tenantId });
    } else {
      await notifyRoles(tenantId, ["HR_ADMIN", "SUPER_ADMIN"], payload);
    }
  }
};
