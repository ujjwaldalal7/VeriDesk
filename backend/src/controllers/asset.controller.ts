import type { Request, Response } from "express";
import { z } from "zod";

import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { designatedApprovers } from "../services/clearance.service.js";
import { notifyUsers } from "../services/notification.service.js";
import type { AuthRequest } from "../types/auth.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createAuditLog } from "../utils/auditLog.js";
import { parseDateOnly } from "../utils/dates.js";
import { requireMyEmployee } from "../utils/currentEmployee.js";
import { ensureEmployeeAccess } from "../utils/employeeAccess.js";
import { getRequiredParam } from "../utils/requestParams.js";

const auditCtx = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get("user-agent") ?? undefined
});

const CATEGORIES = [
  "LAPTOP",
  "PHONE",
  "MONITOR",
  "ACCESSORY",
  "ID_CARD",
  "OTHER"
] as const;

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const holderInclude = {
  assignments: {
    where: { returnedAt: null },
    take: 1,
    include: {
      employee: {
        select: {
          id: true,
          employeeCode: true,
          firstName: true,
          lastName: true,
          department: true
        }
      }
    }
  }
} satisfies Prisma.AssetInclude;

const shape = <T extends { assignments: unknown[] }>(asset: T) => {
  const { assignments, ...rest } = asset;
  return { ...rest, holder: assignments[0] ?? null };
};

/* --------------------------------- list --------------------------------- */

const listQuery = z.object({
  status: z.enum(["AVAILABLE", "ASSIGNED", "IN_REPAIR", "RETIRED"]).optional(),
  category: z.enum(CATEGORIES).optional(),
  q: z.string().trim().max(80).optional()
});

export const listAssets = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const query = listQuery.parse(req.query);

  const where: Prisma.AssetWhereInput = {
    tenantId: auth.tenantId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.category ? { category: query.category } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" } },
            { tag: { contains: query.q, mode: "insensitive" } },
            { serialNumber: { contains: query.q, mode: "insensitive" } }
          ]
        }
      : {})
  };

  const [assets, grouped] = await Promise.all([
    prisma.asset.findMany({
      where,
      include: holderInclude,
      orderBy: [{ status: "asc" }, { tag: "asc" }],
      take: 300
    }),
    prisma.asset.groupBy({
      by: ["status"],
      where: { tenantId: auth.tenantId },
      _count: { _all: true }
    })
  ]);

  const summary = { AVAILABLE: 0, ASSIGNED: 0, IN_REPAIR: 0, RETIRED: 0 };
  grouped.forEach((row) => {
    summary[row.status] = row._count._all;
  });

  res.json({
    success: true,
    data: { assets: assets.map(shape), summary }
  });
});

/* -------------------------------- create -------------------------------- */

const assetBody = z.object({
  tag: z.string().trim().min(2).max(30),
  name: z.string().trim().min(2).max(120),
  category: z.enum(CATEGORIES).default("OTHER"),
  serialNumber: z.string().trim().max(80).optional(),
  purchaseDate: dateString.optional(),
  purchaseCost: z.number().nonnegative().max(100_000_000).optional(),
  notes: z.string().trim().max(500).optional()
});

export const createAsset = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const body = assetBody.parse(req.body);

  const clash = await prisma.asset.findUnique({
    where: { tenantId_tag: { tenantId: auth.tenantId, tag: body.tag } }
  });
  if (clash) throw new ApiError(409, `Asset tag ${body.tag} is already in use`);

  const asset = await prisma.asset.create({
    data: {
      tenantId: auth.tenantId,
      tag: body.tag,
      name: body.name,
      category: body.category,
      serialNumber: body.serialNumber || null,
      purchaseDate: body.purchaseDate ? parseDateOnly(body.purchaseDate) : null,
      purchaseCost:
        body.purchaseCost !== undefined
          ? new Prisma.Decimal(body.purchaseCost)
          : null,
      notes: body.notes || null
    }
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "ASSET_UPDATE",
    entityType: "Asset",
    entityId: asset.id,
    metadata: { op: "create", tag: asset.tag },
    ...auditCtx(req)
  });

  res.status(201).json({ success: true, data: asset });
});

/* -------------------------------- update -------------------------------- */

const updateBody = assetBody.partial().extend({
  status: z.enum(["AVAILABLE", "IN_REPAIR", "RETIRED"]).optional()
});

export const updateAsset = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");
  const body = updateBody.parse(req.body);

  const asset = await prisma.asset.findFirst({
    where: { id, tenantId: auth.tenantId }
  });
  if (!asset) throw new ApiError(404, "Asset not found");

  if (body.status && asset.status === "ASSIGNED") {
    throw new ApiError(409, "Return the asset before changing its status");
  }

  if (body.tag && body.tag !== asset.tag) {
    const clash = await prisma.asset.findUnique({
      where: { tenantId_tag: { tenantId: auth.tenantId, tag: body.tag } }
    });
    if (clash) throw new ApiError(409, `Asset tag ${body.tag} is already in use`);
  }

  const updated = await prisma.asset.update({
    where: { id },
    data: {
      ...(body.tag ? { tag: body.tag } : {}),
      ...(body.name ? { name: body.name } : {}),
      ...(body.category ? { category: body.category } : {}),
      ...(body.status ? { status: body.status } : {}),
      ...(body.serialNumber !== undefined
        ? { serialNumber: body.serialNumber || null }
        : {}),
      ...(body.purchaseDate
        ? { purchaseDate: parseDateOnly(body.purchaseDate) }
        : {}),
      ...(body.purchaseCost !== undefined
        ? { purchaseCost: new Prisma.Decimal(body.purchaseCost) }
        : {}),
      ...(body.notes !== undefined ? { notes: body.notes || null } : {})
    }
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "ASSET_UPDATE",
    entityType: "Asset",
    entityId: id,
    metadata: { op: "update", tag: updated.tag, status: updated.status },
    ...auditCtx(req)
  });

  res.json({ success: true, data: updated });
});

export const deleteAsset = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");

  const asset = await prisma.asset.findFirst({
    where: { id, tenantId: auth.tenantId },
    include: { _count: { select: { assignments: true } } }
  });
  if (!asset) throw new ApiError(404, "Asset not found");

  if (asset._count.assignments > 0) {
    throw new ApiError(
      409,
      "This asset has assignment history. Retire it instead of deleting it."
    );
  }

  await prisma.asset.delete({ where: { id } });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "ASSET_UPDATE",
    entityType: "Asset",
    entityId: id,
    metadata: { op: "delete", tag: asset.tag },
    ...auditCtx(req)
  });

  res.json({ success: true, message: "Asset deleted" });
});

/* ----------------------------- assign / return --------------------------- */

const assignBody = z.object({
  employeeId: z.string().uuid(),
  notes: z.string().trim().max(300).optional()
});

export const assignAsset = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");
  const body = assignBody.parse(req.body);

  const employee = await prisma.employee.findFirst({
    where: { id: body.employeeId, tenantId: auth.tenantId },
    select: {
      id: true,
      userId: true,
      status: true,
      firstName: true,
      lastName: true
    }
  });
  if (!employee) throw new ApiError(404, "Employee not found");
  if (employee.status === "OFFBOARDED") {
    throw new ApiError(400, "Assets cannot be assigned to an offboarded employee");
  }

  const asset = await prisma.$transaction(async (tx) => {
    // Guarded update: only one request can win the AVAILABLE -> ASSIGNED flip.
    const flipped = await tx.asset.updateMany({
      where: { id, tenantId: auth.tenantId, status: "AVAILABLE" },
      data: { status: "ASSIGNED" }
    });

    if (flipped.count === 0) {
      const exists = await tx.asset.findFirst({
        where: { id, tenantId: auth.tenantId },
        select: { status: true }
      });
      if (!exists) throw new ApiError(404, "Asset not found");
      throw new ApiError(
        409,
        `This asset is ${exists.status.toLowerCase().replace("_", " ")} and cannot be assigned`
      );
    }

    await tx.assetAssignment.create({
      data: {
        assetId: id,
        employeeId: employee.id,
        assignedById: auth.userId,
        notes: body.notes || null
      }
    });

    return tx.asset.findUniqueOrThrow({
      where: { id },
      include: holderInclude
    });
  });

  if (employee.userId) {
    await notifyUsers([employee.userId], {
      tenantId: auth.tenantId,
      title: "Asset assigned to you",
      body: `${asset.name} (${asset.tag})`,
      link: "/me",
      kind: "INFO"
    });
  }

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "ASSET_ASSIGN",
    entityType: "Asset",
    entityId: id,
    metadata: {
      tag: asset.tag,
      employeeId: employee.id,
      employee: `${employee.firstName} ${employee.lastName}`
    },
    ...auditCtx(req)
  });

  res.json({ success: true, data: shape(asset) });
});

const returnBody = z.object({
  condition: z.enum(["GOOD", "DAMAGED", "LOST"]).default("GOOD"),
  notes: z.string().trim().max(300).optional()
});

export const returnAsset = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");
  const body = returnBody.parse(req.body);

  const asset = await prisma.$transaction(async (tx) => {
    const open = await tx.assetAssignment.findFirst({
      where: { assetId: id, returnedAt: null, asset: { tenantId: auth.tenantId } },
      include: { asset: true }
    });
    if (!open) throw new ApiError(409, "This asset is not currently assigned");

    await tx.assetAssignment.update({
      where: { id: open.id },
      data: {
        returnedAt: new Date(),
        returnCondition: body.condition,
        notes: body.notes ?? open.notes
      }
    });

    // Damaged goes to repair, lost is retired, good goes back in the pool.
    const nextStatus =
      body.condition === "GOOD"
        ? "AVAILABLE"
        : body.condition === "DAMAGED"
          ? "IN_REPAIR"
          : "RETIRED";

    await tx.asset.update({ where: { id }, data: { status: nextStatus } });

    return tx.asset.findUniqueOrThrow({
      where: { id },
      include: holderInclude
    });
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "ASSET_RETURN",
    entityType: "Asset",
    entityId: id,
    metadata: { tag: asset.tag, condition: body.condition },
    ...auditCtx(req)
  });

  res.json({ success: true, data: shape(asset) });
});

/* --------------------------------- history ------------------------------- */

export const assetHistory = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");

  const asset = await prisma.asset.findFirst({
    where: { id, tenantId: auth.tenantId },
    select: { id: true }
  });
  if (!asset) throw new ApiError(404, "Asset not found");

  const history = await prisma.assetAssignment.findMany({
    where: { assetId: id },
    orderBy: { assignedAt: "desc" },
    include: {
      employee: {
        select: { id: true, employeeCode: true, firstName: true, lastName: true }
      }
    }
  });

  res.json({ success: true, data: history });
});

/* ------------------------- per-employee (self / team) -------------------- */

const assignmentsFor = (employeeId: string) =>
  prisma.assetAssignment.findMany({
    where: { employeeId },
    orderBy: [{ returnedAt: { sort: "asc", nulls: "first" } }, { assignedAt: "desc" }],
    include: {
      asset: {
        select: { id: true, tag: true, name: true, category: true, serialNumber: true }
      }
    }
  });

export const myAssets = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const employee = await requireMyEmployee(auth);
  res.json({ success: true, data: await assignmentsFor(employee.id) });
});

export const employeeAssets = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const employeeId = getRequiredParam(req, "employeeId");

  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, tenantId: auth.tenantId },
    select: { id: true, tenantId: true, userId: true }
  });
  if (!employee) throw new ApiError(404, "Employee not found");

  try {
    await ensureEmployeeAccess(employee, auth);
  } catch (error) {
    // IT clearance approvers need to see what an exiting employee holds.
    const itApprovers = await designatedApprovers(auth.tenantId, "IT");
    if (!itApprovers.includes(auth.userId)) throw error;
  }

  res.json({ success: true, data: await assignmentsFor(employee.id) });
});
