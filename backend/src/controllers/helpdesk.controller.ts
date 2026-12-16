import type { Request, Response } from "express";
import { z } from "zod";

import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { buildAppUrl, sendMail } from "../services/mail.service.js";
import { notifyRoles, notifyUsers } from "../services/notification.service.js";
import type { AuthRequest } from "../types/auth.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createAuditLog } from "../utils/auditLog.js";
import { getRequiredParam } from "../utils/requestParams.js";

const CATEGORIES = [
  "PAYROLL",
  "LEAVE_ATTENDANCE",
  "DOCUMENTS",
  "IT_ASSETS",
  "BENEFITS",
  "POLICY",
  "OTHER"
] as const;
const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
const STATUSES = ["OPEN", "IN_PROGRESS", "WAITING_ON_EMPLOYEE", "RESOLVED", "CLOSED"] as const;

/** Hours HR has to resolve a ticket, by priority. */
const SLA_HOURS: Record<(typeof PRIORITIES)[number], number> = {
  URGENT: 4,
  HIGH: 8,
  MEDIUM: 24,
  LOW: 72
};

const isHr = (role: string) => role === "SUPER_ADMIN" || role === "HR_ADMIN";

const slaDueFrom = (from: Date, priority: (typeof PRIORITIES)[number]) =>
  new Date(from.getTime() + SLA_HOURS[priority] * 3_600_000);

const userBrief = { select: { id: true, email: true, role: true, firstName: true, lastName: true } };

const ticketInclude = {
  requester: userBrief,
  assignee: userBrief,
  _count: { select: { comments: true } }
} satisfies Prisma.TicketInclude;

const slaState = (ticket: {
  status: string;
  slaDueAt: Date;
  createdAt: Date;
  resolvedAt: Date | null;
}) => {
  const closed = ticket.status === "RESOLVED" || ticket.status === "CLOSED";
  const end = closed ? (ticket.resolvedAt ?? new Date()) : new Date();
  const total = ticket.slaDueAt.getTime() - ticket.createdAt.getTime();
  const left = ticket.slaDueAt.getTime() - end.getTime();

  if (closed) return left >= 0 ? "MET" : "BREACHED";
  if (left < 0) return "BREACHED";
  if (left < total * 0.25) return "AT_RISK";
  return "ON_TRACK";
};

const serialize = <T extends { status: string; slaDueAt: Date; createdAt: Date; resolvedAt: Date | null }>(
  t: T
) => ({ ...t, sla: slaState(t) });

const auditCtx = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get("user-agent") ?? undefined
});

/* ------------------------------- create ---------------------------------- */

const createBody = z.object({
  subject: z.string().trim().min(5).max(120),
  description: z.string().trim().min(10).max(4000),
  category: z.enum(CATEGORIES).default("OTHER"),
  priority: z.enum(PRIORITIES).default("MEDIUM")
});

export const createTicket = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const body = createBody.parse(req.body);
  const now = new Date();

  // Per-tenant running number; retried if two tickets race for the same one.
  let ticket;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const last = await prisma.ticket.aggregate({
        where: { tenantId: auth.tenantId },
        _max: { number: true }
      });

      ticket = await prisma.ticket.create({
        data: {
          tenantId: auth.tenantId,
          number: (last._max.number ?? 1000) + 1,
          requesterId: auth.userId,
          subject: body.subject,
          description: body.description,
          category: body.category,
          priority: body.priority,
          slaDueAt: slaDueFrom(now, body.priority)
        },
        include: ticketInclude
      });
      break;
    } catch (error) {
      const raceLost =
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
      if (!raceLost || attempt === 3) throw error;
    }
  }

  await notifyRoles(auth.tenantId, ["HR_ADMIN", "SUPER_ADMIN"], {
    title: `New ticket #${ticket!.number}`,
    body: ticket!.subject,
    link: `/helpdesk?ticket=${ticket!.id}`,
    kind: "APPROVAL"
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "TICKET_CREATE",
    entityType: "Ticket",
    entityId: ticket!.id,
    metadata: { number: ticket!.number, priority: body.priority },
    ...auditCtx(req)
  });

  res.status(201).json({ success: true, data: serialize(ticket!) });
});

/* -------------------------------- list ----------------------------------- */

const listQuery = z.object({
  scope: z.enum(["mine", "all"]).default("mine"),
  status: z.enum(STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  category: z.enum(CATEGORIES).optional(),
  search: z.string().trim().max(80).optional()
});

export const listTickets = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const query = listQuery.parse(req.query);

  if (query.scope === "all" && !isHr(auth.role)) {
    throw new ApiError(403, "Only HR can view all tickets");
  }

  const where: Prisma.TicketWhereInput = { tenantId: auth.tenantId };
  if (query.scope === "mine") where.requesterId = auth.userId;
  if (query.status) where.status = query.status;
  if (query.priority) where.priority = query.priority;
  if (query.category) where.category = query.category;
  if (query.search) {
    const asNumber = Number(query.search.replace("#", ""));
    where.OR = [
      { subject: { contains: query.search, mode: "insensitive" } },
      ...(Number.isInteger(asNumber) ? [{ number: asNumber }] : [])
    ];
  }

  const tickets = await prisma.ticket.findMany({
    where,
    include: ticketInclude,
    orderBy: [{ updatedAt: "desc" }],
    take: 200
  });

  res.json({ success: true, data: tickets.map(serialize) });
});

/* ------------------------------- details --------------------------------- */

const loadTicketFor = async (auth: NonNullable<AuthRequest["user"]>, id: string) => {
  const ticket = await prisma.ticket.findFirst({
    where: { id, tenantId: auth.tenantId },
    include: ticketInclude
  });

  if (!ticket) throw new ApiError(404, "Ticket not found");
  if (!isHr(auth.role) && ticket.requesterId !== auth.userId) {
    throw new ApiError(403, "You cannot view this ticket");
  }

  return ticket;
};

export const getTicket = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const ticket = await loadTicketFor(auth, getRequiredParam(req, "id"));

  const comments = await prisma.ticketComment.findMany({
    where: {
      ticketId: ticket.id,
      ...(isHr(auth.role) ? {} : { isInternal: false })
    },
    orderBy: { createdAt: "asc" },
    include: { author: userBrief }
  });

  res.json({ success: true, data: { ...serialize(ticket), comments } });
});

/* ------------------------------- comment --------------------------------- */

const commentBody = z.object({
  body: z.string().trim().min(1).max(4000),
  isInternal: z.boolean().default(false)
});

export const addComment = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const ticket = await loadTicketFor(auth, getRequiredParam(req, "id"));
  const body = commentBody.parse(req.body);

  if (ticket.status === "CLOSED") {
    throw new ApiError(409, "This ticket is closed. Reopen it to add a comment.");
  }

  const internal = body.isInternal && isHr(auth.role);
  const hr = isHr(auth.role);

  const comment = await prisma.ticketComment.create({
    data: { ticketId: ticket.id, authorId: auth.userId, body: body.body, isInternal: internal },
    include: { author: userBrief }
  });

  const data: Prisma.TicketUpdateInput = {};
  if (hr && !internal && !ticket.firstResponseAt) data.firstResponseAt = new Date();
  // A reply moves the ball: HR reply waits on employee, employee reply reopens HR's queue.
  if (hr && !internal && ticket.status === "OPEN") data.status = "IN_PROGRESS";
  if (!hr && ticket.status === "WAITING_ON_EMPLOYEE") data.status = "IN_PROGRESS";
  if (!hr && ticket.status === "RESOLVED") {
    data.status = "OPEN";
    data.resolvedAt = null;
  }
  await prisma.ticket.update({ where: { id: ticket.id }, data });

  if (!internal) {
    if (hr) {
      await notifyUsers([ticket.requesterId], {
        tenantId: auth.tenantId,
        title: `HR replied on #${ticket.number}`,
        body: body.body.slice(0, 120),
        link: `/helpdesk?ticket=${ticket.id}`
      });
    } else if (ticket.assigneeId) {
      await notifyUsers([ticket.assigneeId], {
        tenantId: auth.tenantId,
        title: `New reply on #${ticket.number}`,
        body: body.body.slice(0, 120),
        link: `/helpdesk?ticket=${ticket.id}`
      });
    } else {
      await notifyRoles(auth.tenantId, ["HR_ADMIN", "SUPER_ADMIN"], {
        title: `New reply on #${ticket.number}`,
        body: body.body.slice(0, 120),
        link: `/helpdesk?ticket=${ticket.id}`
      });
    }
  }

  res.status(201).json({ success: true, data: comment });
});

/* ------------------------------- update ---------------------------------- */

const hrUpdate = z
  .object({
    status: z.enum(STATUSES),
    priority: z.enum(PRIORITIES),
    category: z.enum(CATEGORIES),
    assigneeId: z.string().uuid().nullable()
  })
  .partial();

const requesterUpdate = z.object({ status: z.enum(["CLOSED", "OPEN"]) });

export const updateTicket = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const ticket = await loadTicketFor(auth, getRequiredParam(req, "id"));
  const data: Prisma.TicketUncheckedUpdateInput = {};
  const changes: Record<string, unknown> = {};

  if (isHr(auth.role)) {
    const body = hrUpdate.parse(req.body);

    if (body.assigneeId) {
      const assignee = await prisma.user.findFirst({
        where: {
          id: body.assigneeId,
          tenantId: auth.tenantId,
          isActive: true,
          role: { in: ["HR_ADMIN", "SUPER_ADMIN"] }
        }
      });
      if (!assignee) throw new ApiError(400, "Assignee must be an active HR user");
    }

    if (body.status && body.status !== ticket.status) {
      data.status = body.status;
      changes.status = body.status;
      data.resolvedAt =
        body.status === "RESOLVED" || body.status === "CLOSED" ? new Date() : null;
    }
    if (body.priority && body.priority !== ticket.priority) {
      data.priority = body.priority;
      data.slaDueAt = slaDueFrom(ticket.createdAt, body.priority);
      changes.priority = body.priority;
    }
    if (body.category) data.category = body.category;
    if (body.assigneeId !== undefined && body.assigneeId !== ticket.assigneeId) {
      data.assigneeId = body.assigneeId;
      changes.assigneeId = body.assigneeId;
    }
  } else {
    const body = requesterUpdate.parse(req.body);
    if (body.status === "CLOSED" && ticket.status === "CLOSED") {
      throw new ApiError(409, "Ticket is already closed");
    }
    data.status = body.status;
    changes.status = body.status;
    data.resolvedAt = body.status === "CLOSED" ? new Date() : null;
  }

  if (Object.keys(data).length === 0) {
    return res.json({ success: true, data: serialize(ticket) });
  }

  const updated = await prisma.ticket.update({
    where: { id: ticket.id },
    data,
    include: ticketInclude
  });

  if (changes.status && isHr(auth.role)) {
    await notifyUsers([ticket.requesterId], {
      tenantId: auth.tenantId,
      title: `Ticket #${ticket.number} is now ${String(changes.status).replace(/_/g, " ").toLowerCase()}`,
      body: ticket.subject,
      link: `/helpdesk?ticket=${ticket.id}`,
      kind: changes.status === "RESOLVED" ? "SUCCESS" : "INFO"
    });

    if (changes.status === "RESOLVED") {
      await sendMail({
        tenantId: auth.tenantId,
        to: ticket.requester.email,
        kind: "TICKET_RESOLVED",
        subject: `Ticket #${ticket.number} resolved: ${ticket.subject}`,
        content: {
          heading: `Your ticket #${ticket.number} has been resolved`,
          paragraphs: [
            ticket.subject,
            "If this did not fix your issue, open the ticket and reply to reopen it."
          ],
          ctaLabel: "View ticket",
          ctaUrl: buildAppUrl(`/helpdesk?ticket=${ticket.id}`)
        }
      });
    }
  }

  if (changes.assigneeId) {
    await notifyUsers([changes.assigneeId as string], {
      tenantId: auth.tenantId,
      title: `Ticket #${ticket.number} assigned to you`,
      body: ticket.subject,
      link: `/helpdesk?ticket=${ticket.id}`,
      kind: "APPROVAL"
    });
  }

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "TICKET_UPDATE",
    entityType: "Ticket",
    entityId: ticket.id,
    metadata: { number: ticket.number, ...changes } as Prisma.InputJsonValue,
    ...auditCtx(req)
  });

  res.json({ success: true, data: serialize(updated) });
});

/* -------------------------------- extras --------------------------------- */

export const listAssignees = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const users = await prisma.user.findMany({
    where: { tenantId: auth.tenantId, isActive: true, role: { in: ["HR_ADMIN", "SUPER_ADMIN"] } },
    select: { id: true, email: true, firstName: true, lastName: true, role: true },
    orderBy: { email: "asc" }
  });
  res.json({ success: true, data: users });
});

export const ticketStats = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;

  const tickets = await prisma.ticket.findMany({
    where: { tenantId: auth.tenantId },
    select: {
      status: true,
      category: true,
      slaDueAt: true,
      createdAt: true,
      resolvedAt: true,
      firstResponseAt: true
    }
  });

  const open = tickets.filter((t) => t.status !== "RESOLVED" && t.status !== "CLOSED");
  const resolved = tickets.filter((t) => t.resolvedAt);
  const responded = tickets.filter((t) => t.firstResponseAt);
  const avg = (values: number[]) =>
    values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;

  const metSla = resolved.filter((t) => t.resolvedAt! <= t.slaDueAt).length;

  const byCategory: Record<string, number> = {};
  for (const t of tickets) byCategory[t.category] = (byCategory[t.category] ?? 0) + 1;

  res.json({
    success: true,
    data: {
      total: tickets.length,
      open: open.length,
      breached: open.filter((t) => t.slaDueAt < new Date()).length,
      resolved: resolved.length,
      slaCompliancePct: resolved.length ? Math.round((metSla / resolved.length) * 100) : null,
      avgResolutionHours: avg(resolved.map((t) => (t.resolvedAt!.getTime() - t.createdAt.getTime()) / 3_600_000)),
      avgFirstResponseHours: avg(responded.map((t) => (t.firstResponseAt!.getTime() - t.createdAt.getTime()) / 3_600_000)),
      byCategory
    }
  });
});
