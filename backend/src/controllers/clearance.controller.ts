import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import type { AuthRequest } from "../types/auth.js";
import { getRequiredParam } from "../utils/requestParams.js";
import { ensureEmployeeAccess } from "../utils/employeeAccess.js";
import { createAuditLog } from "../utils/auditLog.js";
import type { AuthPayload } from "../types/auth.js";
import {
  CLEARANCE_DEPARTMENTS,
  canClearDepartment,
  clearanceBlocker,
  departmentsFor,
  isAnyApprover,
  notifyClearanceApprovers
} from "../services/clearance.service.js";
import { notifyUsers } from "../services/notification.service.js";

const resignationSchema = z.object({
  resignationDate: z.coerce.date(),
  lastWorkingDay: z.coerce.date()
});

const clearanceUpdateSchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]),
  remarks: z.string().trim().max(500).optional()
});

const allowedDepartments = ["IT", "FINANCE", "HR"] as const;

type ClearanceDepartment = (typeof allowedDepartments)[number];

/**
 * Admins, the employee themselves, their manager and any designated
 * clearance approver may look at an employee's clearance records.
 */
const ensureClearanceVisibility = async (
  employee: { id: string; tenantId: string; userId: string | null },
  auth: AuthPayload
) => {
  try {
    await ensureEmployeeAccess(employee, auth);
  } catch (error) {
    if (
      employee.tenantId === auth.tenantId &&
      (await isAnyApprover(auth))
    ) {
      return;
    }
    throw error;
  }
};

/**
 * Submit resignation and create the three required
 * department clearance records.
 */
export const submitResignation = asyncHandler(
  async (req: Request, res: Response) => {
    const auth = (req as AuthRequest).user!;

    const employeeId = getRequiredParam(req, "employeeId");

    const data = resignationSchema.parse(req.body);

    if (data.lastWorkingDay < data.resignationDate) {
      throw new ApiError(
        400,
        "Last working day cannot be before resignation date"
      );
    }

    const employee = await prisma.employee.findFirst({
      where: {
        id: employeeId,
        tenantId: auth.tenantId
      }
    });

    if (!employee) {
      throw new ApiError(404, "Employee not found");
    }

    if (employee.status !== "ACTIVE") {
      throw new ApiError(400, "Only active employees can start offboarding");
    }

    if (data.resignationDate < employee.joiningDate) {
      throw new ApiError(
        400,
        "Resignation date cannot be before joining date"
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const updatedEmployee = await tx.employee.update({
        where: {
          id: employee.id
        },
        data: {
          resignationDate: data.resignationDate,
          lastWorkingDay: data.lastWorkingDay,
          status: "RESIGNED"
        }
      });

      await tx.departmentClearance.createMany({
        data: allowedDepartments.map((department) => ({
          employeeId: employee.id,
          department,
          status: "PENDING"
        })),
        skipDuplicates: true
      });

      const clearances = await tx.departmentClearance.findMany({
        where: {
          employeeId: employee.id
        },
        orderBy: {
          department: "asc"
        }
      });

      return {
        employee: updatedEmployee,
        clearances
      };
    });

    await createAuditLog({
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: "EMPLOYEE_RESIGN",
      entityType: "Employee",
      entityId: result.employee.id,
      metadata: {
        employeeCode: result.employee.employeeCode,
        resignationDate: result.employee.resignationDate?.toISOString(),
        lastWorkingDay: result.employee.lastWorkingDay?.toISOString()
      },
      ipAddress: req.ip,
      userAgent: req.get("user-agent") ?? undefined
    });

    await notifyClearanceApprovers(
      auth.tenantId,
      `${result.employee.firstName} ${result.employee.lastName}`
    );

    res.status(201).json({
      success: true,
      message: "Resignation submitted and clearance process started",
      data: result
    });
  }
);

/**
 * Get all clearance records for an employee.
 */
export const getEmployeeClearances = asyncHandler(
  async (req: Request, res: Response) => {
    const auth = (req as AuthRequest).user!;

    const employeeId = getRequiredParam(req, "employeeId");

    const employee = await prisma.employee.findFirst({
      where: {
        id: employeeId,
        tenantId: auth.tenantId
      },
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        tenantId: true,
        userId: true,
        status: true,
        resignationDate: true,
        lastWorkingDay: true
      }
    });

    if (!employee) {
      throw new ApiError(404, "Employee not found");
    }

    await ensureClearanceVisibility(employee, auth);

    const records = await prisma.departmentClearance.findMany({
      where: {
        employeeId: employee.id
      },
      include: {
        clearedBy: {
          select: {
            id: true,
            email: true,
            role: true
          }
        }
      },
      orderBy: {
        department: "asc"
      }
    });

    const clearances = await Promise.all(
      records.map(async (record) => ({
        ...record,
        canAct:
          employee.status === "RESIGNED" &&
          record.status !== "APPROVED" &&
          (await canClearDepartment(auth, record.department)),
        blocker:
          record.status === "APPROVED"
            ? null
            : await clearanceBlocker(employee.id, record.department)
      }))
    );

    res.json({
      success: true,
      data: {
        employee,
        clearances
      }
    });
  }
);

/**
 * Approve or reject one department clearance.
 *
 * HR_ADMIN and SUPER_ADMIN can update IT, FINANCE and HR
 * clearance records.
 *
 * When all three departments are APPROVED, the employee
 * is automatically moved from RESIGNED to OFFBOARDED.
 */
export const updateClearance = asyncHandler(
  async (req: Request, res: Response) => {
    const auth = (req as AuthRequest).user!;

    const employeeId = getRequiredParam(req, "employeeId");

    const departmentParam = getRequiredParam(
      req,
      "department"
    );

    if (
      !allowedDepartments.includes(
        departmentParam as ClearanceDepartment
      )
    ) {
      throw new ApiError(
        400,
        "Invalid clearance department"
      );
    }

    const department =
      departmentParam as ClearanceDepartment;

    const data = clearanceUpdateSchema.parse(req.body);

    if (data.status === "REJECTED" && !data.remarks) {
      throw new ApiError(400, "Remarks are required when rejecting a clearance");
    }

    // Designated department approvers (or HR when none are set) decide.
    if (!(await canClearDepartment(auth, department))) {
      throw new ApiError(
        403,
        `You are not an approver for ${department} clearance`
      );
    }

    const employee = await prisma.employee.findFirst({
      where: {
        id: employeeId,
        tenantId: auth.tenantId
      }
    });

    if (!employee) {
      throw new ApiError(
        404,
        "Employee not found"
      );
    }

    if (employee.status !== "RESIGNED") {
      throw new ApiError(
        400,
        "Clearance can only be updated for a resigned employee"
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        const clearance =
          await tx.departmentClearance.findUnique({
            where: {
              employeeId_department: {
                employeeId: employee.id,
                department
              }
            }
          });

        if (!clearance) {
          throw new ApiError(
            404,
            "Clearance record not found"
          );
        }

        if (clearance.status === "APPROVED") {
          throw new ApiError(
            400,
            "This clearance has already been approved"
          );
        }

        if (data.status === "PENDING" && clearance.status !== "REJECTED") {
          throw new ApiError(400, "Only a rejected clearance can be returned to pending");
        }

        if (data.status === "APPROVED") {
          const blocker = await clearanceBlocker(employee.id, department);
          if (blocker) {
            throw new ApiError(409, `Cannot approve ${department} clearance: ${blocker}`);
          }
        }

        const updatedClearance =
          await tx.departmentClearance.update({
            where: {
              id: clearance.id
            },
            data: {
              status: data.status,
              remarks: data.remarks,
              clearedById: data.status === "PENDING" ? null : auth.userId,
              clearedAt: data.status === "PENDING" ? null : new Date()
            },
            include: {
              clearedBy: {
                select: {
                  id: true,
                  email: true,
                  role: true
                }
              }
            }
          });

        // Check all three departments after this update.
        const allClearances =
          await tx.departmentClearance.findMany({
            where: {
              employeeId: employee.id
            }
          });

        const allApproved =
          allClearances.length ===
            allowedDepartments.length &&
          allClearances.every(
            (item) => item.status === "APPROVED"
          );

        let updatedEmployee = employee;

        if (allApproved) {
          updatedEmployee =
            await tx.employee.update({
              where: {
                id: employee.id
              },
              data: {
                status: "OFFBOARDED",
              }
            });
        }

        return {
          updatedClearance,
          updatedEmployee,
          allApproved
        };
      }
    );

    await createAuditLog({
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: "CLEARANCE_UPDATE",
      entityType: "DepartmentClearance",
      entityId: result.updatedClearance.id,
      metadata: {
        employeeId: result.updatedEmployee.id,
        employeeCode: result.updatedEmployee.employeeCode,
        department,
        status: result.updatedClearance.status,
        allApproved: result.allApproved
      },
      ipAddress: req.ip,
      userAgent: req.get("user-agent") ?? undefined
    });

    if (result.allApproved && result.updatedEmployee.userId) {
      await notifyUsers([result.updatedEmployee.userId], {
        tenantId: auth.tenantId,
        title: "Exit clearance complete",
        body: "All departments have cleared you. Your exit documents are being prepared.",
        link: "/documents",
        kind: "SUCCESS"
      });
    }

    res.json({
      success: true,
      message: result.allApproved
        ? "Clearance approved and employee successfully offboarded"
        : `Clearance ${data.status.toLowerCase()} successfully`,
      data: {
        clearance: result.updatedClearance,
        employee: result.updatedEmployee,
        allApproved: result.allApproved,
        exitDocumentsUnlocked: result.allApproved
      }
    });
  }
);

/**
 * Check whether all three departments have approved
 * the employee's offboarding clearance.
 */
export const getClearanceStatus = asyncHandler(
  async (req: Request, res: Response) => {
    const auth = (req as AuthRequest).user!;

    const employeeId = getRequiredParam(req, "employeeId");

    const employee = await prisma.employee.findFirst({
      where: {
        id: employeeId,
        tenantId: auth.tenantId
      },
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        tenantId: true,
        userId: true,
        status: true
      }
    });

    if (!employee) {
      throw new ApiError(404, "Employee not found");
    }

    await ensureClearanceVisibility(employee, auth);

    const clearances =
      await prisma.departmentClearance.findMany({
        where: {
          employeeId: employee.id
        }
      });

    const approvedCount = clearances.filter(
      (clearance) => clearance.status === "APPROVED"
    ).length;

    const rejectedCount = clearances.filter(
      (clearance) => clearance.status === "REJECTED"
    ).length;

    const pendingCount = clearances.filter(
      (clearance) => clearance.status === "PENDING"
    ).length;

    const allApproved =
      clearances.length === CLEARANCE_DEPARTMENTS.length &&
      clearances.every(
        (clearance) => clearance.status === "APPROVED"
      );

    res.json({
      success: true,
      data: {
        employee,
        clearances,
        summary: {
          total: clearances.length,
          approved: approvedCount,
          rejected: rejectedCount,
          pending: pendingCount,
          allApproved
        },
        exitDocumentsUnlocked: allApproved
      }
    });
  }
);


/**
 * Pending clearances the current user is allowed to decide, across all
 * resigned employees. Drives the "my clearance tasks" queue.
 */
export const clearanceQueue = asyncHandler(
  async (req: Request, res: Response) => {
    const auth = (req as AuthRequest).user!;
    const departments = await departmentsFor(auth);

    if (departments.length === 0) {
      res.json({ success: true, data: { departments: [], items: [] } });
      return;
    }

    const records = await prisma.departmentClearance.findMany({
      where: {
        department: { in: departments },
        status: { in: ["PENDING", "REJECTED"] },
        employee: { tenantId: auth.tenantId, status: "RESIGNED" }
      },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            department: true,
            designation: true,
            lastWorkingDay: true
          }
        }
      },
      orderBy: { employee: { lastWorkingDay: "asc" } }
    });

    const items = await Promise.all(
      records.map(async (record) => ({
        id: record.id,
        department: record.department,
        status: record.status,
        remarks: record.remarks,
        employee: record.employee,
        blocker: await clearanceBlocker(record.employeeId, record.department)
      }))
    );

    res.json({ success: true, data: { departments, items } });
  }
);

/** Who signs off each department, plus the people who could be chosen. */
export const getClearanceApprovers = asyncHandler(
  async (req: Request, res: Response) => {
    const auth = (req as AuthRequest).user!;

    const [rows, users] = await Promise.all([
      prisma.clearanceApprover.findMany({
        where: { tenantId: auth.tenantId },
        include: {
          user: {
            select: { id: true, email: true, firstName: true, lastName: true, role: true }
          }
        }
      }),
      prisma.user.findMany({
        where: { tenantId: auth.tenantId, isActive: true },
        select: { id: true, email: true, firstName: true, lastName: true, role: true },
        orderBy: { email: "asc" }
      })
    ]);

    res.json({
      success: true,
      data: {
        departments: CLEARANCE_DEPARTMENTS.map((department) => ({
          department,
          approvers: rows
            .filter((row) => row.department === department)
            .map((row) => row.user)
        })),
        users
      }
    });
  }
);

const approversSchema = z.object({
  userIds: z.array(z.string().uuid()).max(10)
});

export const setClearanceApprovers = asyncHandler(
  async (req: Request, res: Response) => {
    const auth = (req as AuthRequest).user!;
    const department = getRequiredParam(req, "department");

    if (!CLEARANCE_DEPARTMENTS.includes(department as never)) {
      throw new ApiError(400, "Invalid clearance department");
    }

    const { userIds } = approversSchema.parse(req.body);
    const unique = [...new Set(userIds)];

    const valid = await prisma.user.count({
      where: { id: { in: unique }, tenantId: auth.tenantId, isActive: true }
    });
    if (valid !== unique.length) {
      throw new ApiError(400, "One or more selected users are not valid");
    }

    await prisma.$transaction([
      prisma.clearanceApprover.deleteMany({
        where: {
          tenantId: auth.tenantId,
          department: department as (typeof CLEARANCE_DEPARTMENTS)[number]
        }
      }),
      prisma.clearanceApprover.createMany({
        data: unique.map((userId) => ({
          tenantId: auth.tenantId,
          department: department as (typeof CLEARANCE_DEPARTMENTS)[number],
          userId
        }))
      })
    ]);

    await createAuditLog({
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: "CLEARANCE_APPROVER_UPDATE",
      entityType: "ClearanceApprover",
      entityId: department,
      metadata: { department, userIds: unique },
      ipAddress: req.ip,
      userAgent: req.get("user-agent") ?? undefined
    });

    res.json({ success: true, message: "Approvers updated" });
  }
);
