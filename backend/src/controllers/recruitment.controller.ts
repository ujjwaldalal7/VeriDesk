import type { Request, Response } from "express";
import { z } from "zod";

import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { issueOnboardingInvite } from "../services/onboarding.service.js";
import type { AuthRequest } from "../types/auth.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { effectiveStatus, serializeOffer } from "./offer.controller.js";
import { createAuditLog } from "../utils/auditLog.js";
import { getRequiredParam } from "../utils/requestParams.js";

const STAGES = ["APPLIED", "SCREENING", "INTERVIEW", "OFFER", "HIRED", "REJECTED"] as const;

const ctx = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get("user-agent") ?? undefined
});

/* --------------------------------- jobs ---------------------------------- */

const jobBody = z.object({
  title: z.string().trim().min(2).max(100),
  department: z.string().trim().min(2).max(100),
  location: z.string().trim().max(100).default(""),
  employmentType: z.string().trim().max(40).default("Full-time"),
  openings: z.number().int().min(1).max(500).default(1),
  description: z.string().trim().max(4000).default("")
});

export const listJobs = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;

  const jobs = await prisma.jobOpening.findMany({
    where: { tenantId: auth.tenantId },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    include: { candidates: { select: { stage: true } } }
  });

  res.json({
    success: true,
    data: jobs.map(({ candidates, ...job }) => {
      const byStage: Record<string, number> = {};
      for (const c of candidates) byStage[c.stage] = (byStage[c.stage] ?? 0) + 1;
      return { ...job, candidateCount: candidates.length, byStage };
    })
  });
});

export const createJob = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const body = jobBody.parse(req.body);

  const job = await prisma.jobOpening.create({
    data: { ...body, tenantId: auth.tenantId }
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "JOB_UPDATE",
    entityType: "JobOpening",
    entityId: job.id,
    metadata: { created: job.title },
    ...ctx(req)
  });

  res.status(201).json({ success: true, data: job });
});

export const updateJob = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");
  const body = jobBody
    .partial()
    .extend({ status: z.enum(["OPEN", "ON_HOLD", "CLOSED"]).optional() })
    .parse(req.body);

  const job = await prisma.jobOpening.findFirst({ where: { id, tenantId: auth.tenantId } });
  if (!job) throw new ApiError(404, "Job not found");

  const updated = await prisma.jobOpening.update({ where: { id }, data: body });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "JOB_UPDATE",
    entityType: "JobOpening",
    entityId: id,
    metadata: body as Prisma.InputJsonValue,
    ...ctx(req)
  });

  res.json({ success: true, data: updated });
});

/* ------------------------------- candidates ------------------------------- */

const candidateBody = z.object({
  jobId: z.string().uuid(),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(30).optional(),
  source: z.string().trim().max(60).optional(),
  resumeUrl: z.string().trim().url().max(500).optional(),
  expectedSalary: z.number().nonnegative().optional()
});

export const listCandidates = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const query = z
    .object({
      jobId: z.string().uuid().optional(),
      search: z.string().trim().max(80).optional()
    })
    .parse(req.query);

  const where: Prisma.CandidateWhereInput = { tenantId: auth.tenantId };
  if (query.jobId) where.jobId = query.jobId;
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: "insensitive" } },
      { email: { contains: query.search, mode: "insensitive" } }
    ];
  }

  const candidates = await prisma.candidate.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    include: {
      job: { select: { id: true, title: true, department: true } },
      offers: { orderBy: { createdAt: "desc" }, take: 1 }
    },
    take: 500
  });

  res.json({
    success: true,
    data: candidates.map(({ offers, ...c }) => ({
      ...c,
      expectedSalary: c.expectedSalary === null ? null : Number(c.expectedSalary),
      offerStatus: offers[0] ? effectiveStatus(offers[0]) : null
    }))
  });
});

export const getCandidate = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");

  const candidate = await prisma.candidate.findFirst({
    where: { id, tenantId: auth.tenantId },
    include: {
      job: { select: { id: true, title: true, department: true } },
      offers: { orderBy: { createdAt: "desc" } },
      events: {
        orderBy: { createdAt: "desc" },
        include: { actor: { select: { email: true, firstName: true, lastName: true } } }
      }
    }
  });
  if (!candidate) throw new ApiError(404, "Candidate not found");

  res.json({
    success: true,
    data: {
      ...candidate,
      offers: candidate.offers.map(serializeOffer),
      expectedSalary: candidate.expectedSalary === null ? null : Number(candidate.expectedSalary)
    }
  });
});

export const createCandidate = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const body = candidateBody.parse(req.body);

  const job = await prisma.jobOpening.findFirst({
    where: { id: body.jobId, tenantId: auth.tenantId }
  });
  if (!job) throw new ApiError(404, "Job not found");
  if (job.status === "CLOSED") throw new ApiError(400, "This job is closed");

  const duplicate = await prisma.candidate.findUnique({
    where: { jobId_email: { jobId: body.jobId, email: body.email } }
  });
  if (duplicate) throw new ApiError(409, "This candidate has already applied for this job");

  const candidate = await prisma.candidate.create({
    data: {
      ...body,
      tenantId: auth.tenantId,
      events: {
        create: { type: "STAGE", toStage: "APPLIED", actorId: auth.userId, body: "Added to pipeline" }
      }
    }
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "CANDIDATE_UPDATE",
    entityType: "Candidate",
    entityId: candidate.id,
    metadata: { created: candidate.name, job: job.title },
    ...ctx(req)
  });

  res.status(201).json({ success: true, data: candidate });
});

export const updateCandidate = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");
  const body = candidateBody
    .omit({ jobId: true, email: true })
    .partial()
    .extend({ rating: z.number().int().min(1).max(5).nullable().optional() })
    .parse(req.body);

  const candidate = await prisma.candidate.findFirst({ where: { id, tenantId: auth.tenantId } });
  if (!candidate) throw new ApiError(404, "Candidate not found");

  const updated = await prisma.candidate.update({ where: { id }, data: body });
  res.json({ success: true, data: updated });
});

export const moveCandidate = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");
  const body = z
    .object({
      stage: z.enum(STAGES),
      note: z.string().trim().max(1000).optional()
    })
    .parse(req.body);

  const candidate = await prisma.candidate.findFirst({ where: { id, tenantId: auth.tenantId } });
  if (!candidate) throw new ApiError(404, "Candidate not found");
  if (candidate.stage === "HIRED") {
    throw new ApiError(409, "This candidate has already been hired");
  }
  if (body.stage === "HIRED") {
    throw new ApiError(400, "Use the Hire action to convert a candidate into an employee");
  }
  if (body.stage === candidate.stage) return res.json({ success: true, data: candidate });
  if (body.stage === "REJECTED" && !body.note) {
    throw new ApiError(400, "Please add a short reason when rejecting a candidate");
  }

  if (candidate.stage === "OFFER") {
    // Leaving the Offer stage cancels an offer that is still awaiting a reply.
    await prisma.jobOffer.updateMany({
      where: { candidateId: id, status: "SENT" },
      data: { status: "WITHDRAWN", respondedAt: new Date() }
    });
  }

  const updated = await prisma.candidate.update({
    where: { id },
    data: {
      stage: body.stage,
      events: {
        create: {
          type: "STAGE",
          fromStage: candidate.stage,
          toStage: body.stage,
          actorId: auth.userId,
          body: body.note
        }
      }
    }
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "CANDIDATE_UPDATE",
    entityType: "Candidate",
    entityId: id,
    metadata: { from: candidate.stage, to: body.stage },
    ...ctx(req)
  });

  res.json({ success: true, data: updated });
});

export const addCandidateNote = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");
  const { body } = z.object({ body: z.string().trim().min(1).max(2000) }).parse(req.body);

  const candidate = await prisma.candidate.findFirst({ where: { id, tenantId: auth.tenantId } });
  if (!candidate) throw new ApiError(404, "Candidate not found");

  const event = await prisma.candidateEvent.create({
    data: { candidateId: id, type: "NOTE", actorId: auth.userId, body }
  });

  res.status(201).json({ success: true, data: event });
});

/* --------------------------------- hire ---------------------------------- */

/** Suggest the next EMP### code for the tenant. */
export const nextEmployeeCode = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const codes = await prisma.employee.findMany({
    where: { tenantId: auth.tenantId, employeeCode: { startsWith: "EMP" } },
    select: { employeeCode: true }
  });

  const max = codes.reduce((acc, { employeeCode }) => {
    const n = Number(employeeCode.replace(/^EMP/, ""));
    return Number.isInteger(n) && n > acc ? n : acc;
  }, 0);

  res.json({ success: true, data: { code: `EMP${String(max + 1).padStart(3, "0")}` } });
});

const hireBody = z.object({
  employeeCode: z.string().trim().min(1).max(30),
  sendInvite: z.boolean().default(true)
});

export const hireCandidate = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const id = getRequiredParam(req, "id");
  const body = hireBody.parse(req.body);

  const candidate = await prisma.candidate.findFirst({
    where: { id, tenantId: auth.tenantId },
    include: { job: true, offers: { where: { status: "ACCEPTED" }, orderBy: { createdAt: "desc" }, take: 1 } }
  });
  if (!candidate) throw new ApiError(404, "Candidate not found");
  if (candidate.stage === "HIRED") throw new ApiError(409, "Candidate is already hired");
  if (candidate.stage !== "OFFER") {
    throw new ApiError(400, "Move the candidate to the Offer stage before hiring");
  }

  const offer = candidate.offers[0];
  if (!offer) {
    throw new ApiError(400, "Send an offer and wait for the candidate to accept it before hiring");
  }

  const clash = await prisma.employee.findFirst({
    where: { tenantId: auth.tenantId, employeeCode: body.employeeCode }
  });
  if (clash) throw new ApiError(409, "Employee code already exists in this organization");

  const emailTaken = await prisma.user.findUnique({ where: { email: candidate.email } });
  if (emailTaken) throw new ApiError(409, "A user with this email already exists");

  const [firstName, ...rest] = candidate.name.split(/\s+/);

  const employee = await prisma.$transaction(async (tx) => {
    const created = await tx.employee.create({
      data: {
        tenantId: auth.tenantId,
        employeeCode: body.employeeCode,
        email: candidate.email,
        firstName: firstName ?? candidate.name,
        lastName: rest.join(" ") || "-",
        department: offer.department,
        designation: offer.designation,
        joiningDate: offer.joiningDate,
        basicSalary: offer.basicSalary,
        hra: offer.hra,
        allowances: offer.allowances,
        deductions: offer.deductions
      }
    });

    // The accepted offer letter becomes the employee's verified offer document.
    await tx.generatedDocument.create({
      data: {
        tenantId: auth.tenantId,
        employeeId: created.id,
        docNumber: offer.docNumber,
        docType: "OFFER_LETTER",
        verificationHash: offer.verificationHash,
        pdfUrl: offer.pdfUrl,
        metadataJson: {
          employeeName: candidate.name,
          employeeCode: created.employeeCode,
          source: "RECRUITMENT_OFFER",
          offerId: offer.id,
          acceptedAt: offer.respondedAt?.toISOString() ?? null,
          generatedAt: offer.createdAt.toISOString()
        }
      }
    });

    await tx.candidate.update({
      where: { id },
      data: {
        stage: "HIRED",
        hiredEmployeeId: created.id,
        events: {
          create: {
            type: "STAGE",
            fromStage: candidate.stage,
            toStage: "HIRED",
            actorId: auth.userId,
            body: `Hired as ${created.employeeCode}`
          }
        }
      }
    });

    return created;
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "CANDIDATE_HIRED",
    entityType: "Candidate",
    entityId: id,
    metadata: { employeeId: employee.id, employeeCode: employee.employeeCode },
    ...ctx(req)
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "EMPLOYEE_CREATE",
    entityType: "Employee",
    entityId: employee.id,
    metadata: { employeeCode: employee.employeeCode, source: "RECRUITMENT" },
    ...ctx(req)
  });

  // The hire is already committed; an invite problem must not undo it.
  let invite: { inviteUrl: string; emailStatus: string } | null = null;
  let inviteError: string | null = null;

  if (body.sendInvite) {
    try {
      const issued = await issueOnboardingInvite({
        tenantId: auth.tenantId,
        actorId: auth.userId,
        employeeId: employee.id,
        ...ctx(req)
      });
      invite = { inviteUrl: issued.inviteUrl, emailStatus: issued.mail.status };
    } catch (error) {
      inviteError = error instanceof Error ? error.message : "Invite could not be sent";
    }
  }

  res.status(201).json({
    success: true,
    data: { employeeId: employee.id, employeeCode: employee.employeeCode, invite, inviteError }
  });
});

export const recruitmentSummary = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;

  const [jobs, grouped] = await Promise.all([
    prisma.jobOpening.count({ where: { tenantId: auth.tenantId, status: "OPEN" } }),
    prisma.candidate.groupBy({
      by: ["stage"],
      where: { tenantId: auth.tenantId },
      _count: { _all: true }
    })
  ]);

  const stages: Record<string, number> = {};
  for (const g of grouped) stages[g.stage] = g._count._all;

  res.json({ success: true, data: { openJobs: jobs, stages } });
});
