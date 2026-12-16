import type { Request, Response } from "express";
import { Readable } from "node:stream";
import { z } from "zod";

import type { JobOffer, OfferStatus } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { buildAppUrl, sendMail } from "../services/mail.service.js";
import { notifyRoles } from "../services/notification.service.js";
import {
  discardOfferLetter,
  formatLongDate,
  renderOfferLetter
} from "../services/offerLetter.service.js";
import type { AuthRequest } from "../types/auth.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createAuditLog } from "../utils/auditLog.js";
import { getRequiredParam } from "../utils/requestParams.js";
import { createSecureToken } from "../utils/tokens.js";

type EffectiveOfferStatus = OfferStatus | "EXPIRED";

const ctx = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get("user-agent") ?? undefined
});

export const effectiveStatus = (offer: Pick<JobOffer, "status" | "expiresAt">): EffectiveOfferStatus =>
  offer.status === "SENT" && offer.expiresAt.getTime() < Date.now() ? "EXPIRED" : offer.status;

const money = (value: unknown) => Number(value);
const netPay = (o: Pick<JobOffer, "basicSalary" | "hra" | "allowances" | "deductions">) =>
  money(o.basicSalary) + money(o.hra) + money(o.allowances) - money(o.deductions);

export const serializeOffer = (offer: JobOffer) => ({
  id: offer.id,
  candidateId: offer.candidateId,
  designation: offer.designation,
  department: offer.department,
  joiningDate: offer.joiningDate,
  basicSalary: money(offer.basicSalary),
  hra: money(offer.hra),
  allowances: money(offer.allowances),
  deductions: money(offer.deductions),
  netMonthly: netPay(offer),
  status: effectiveStatus(offer),
  expiresAt: offer.expiresAt,
  respondedAt: offer.respondedAt,
  declineReason: offer.declineReason,
  docNumber: offer.docNumber,
  verificationHash: offer.verificationHash,
  offerUrl: buildAppUrl(`/offer/${offer.token}`),
  createdAt: offer.createdAt
});

const startOfTodayUtc = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};

const inr = (n: number) => `INR ${n.toLocaleString("en-IN")}`;

const streamPdf = async (res: Response, pdfUrl: string | null, filename: string, inline = false) => {
  if (!pdfUrl) throw new ApiError(404, "PDF file is not available for this offer");

  let upstream: globalThis.Response;
  try {
    upstream = await fetch(pdfUrl);
  } catch {
    throw new ApiError(502, "Unable to retrieve the offer letter");
  }
  if (!upstream.ok || !upstream.body) throw new ApiError(502, "Unable to retrieve the offer letter");

  res.status(200);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `${inline ? "inline" : "attachment"}; filename="${filename}"`);
  Readable.fromWeb(upstream.body as import("node:stream/web").ReadableStream).pipe(res);
};

/* ------------------------------ HR actions ------------------------------- */

const sendOfferBody = z.object({
  designation: z.string().trim().min(1).max(100),
  department: z.string().trim().min(1).max(100),
  joiningDate: z.coerce.date(),
  basicSalary: z.number().positive("Basic salary must be greater than zero"),
  hra: z.number().nonnegative().default(0),
  allowances: z.number().nonnegative().default(0),
  deductions: z.number().nonnegative().default(0),
  validDays: z.number().int().min(1).max(30).default(7)
});

const buildOfferEmail = (params: {
  candidateName: string;
  companyName: string;
  offer: JobOffer;
  pdfName: string;
  reminder?: boolean;
}) => ({
  subject: `${params.reminder ? "Reminder: " : ""}Offer of employment: ${params.offer.designation} at ${params.companyName}`,
  content: {
    preheader: `Your offer from ${params.companyName} is ready to review`,
    heading: `Congratulations, ${params.candidateName.split(/\s+/)[0]}!`,
    paragraphs: [
      `We are pleased to offer you the position of ${params.offer.designation} in ${params.offer.department} at ${params.companyName}.`,
      "Your offer letter is attached. Please review it and confirm your decision using the secure link below."
    ],
    details: [
      { label: "Position", value: params.offer.designation },
      { label: "Department", value: params.offer.department },
      { label: "Joining date", value: formatLongDate(params.offer.joiningDate) },
      { label: "Net monthly", value: inr(netPay(params.offer)) },
      { label: "Respond by", value: formatLongDate(params.offer.expiresAt) },
      { label: "Attachment", value: params.pdfName }
    ],
    ctaLabel: "Review and respond",
    ctaUrl: buildAppUrl(`/offer/${params.offer.token}`),
    footnote: "If you were not expecting this email, you can ignore it."
  }
});

const fetchPdfBuffer = async (url: string | null): Promise<Buffer | undefined> => {
  if (!url) return undefined;
  try {
    const response = await fetch(url);
    if (!response.ok) return undefined;
    return Buffer.from(await response.arrayBuffer());
  } catch {
    return undefined;
  }
};

export const sendOffer = asyncHandler(async (req: Request, res: Response) => {
  const auth = (req as AuthRequest).user!;
  const candidateId = getRequiredParam(req, "id");
  const body = sendOfferBody.parse(req.body);

  const candidate = await prisma.candidate.findFirst({
    where: { id: candidateId, tenantId: auth.tenantId },
    include: { offers: { orderBy: { createdAt: "desc" } } }
  });
  if (!candidate) throw new ApiError(404, "Candidate not found");
  if (candidate.stage !== "OFFER") {
    throw new ApiError(400, "Move the candidate to the Offer stage before sending an offer");
  }

  if (candidate.offers.some((o) => o.status === "ACCEPTED")) {
    throw new ApiError(409, "This offer was already accepted. Use Hire to continue.");
  }
  if (candidate.offers.some((o) => effectiveStatus(o) === "SENT")) {
    throw new ApiError(409, "An offer is already awaiting a response. Withdraw it before sending a new one.");
  }

  if (body.joiningDate.getTime() < startOfTodayUtc().getTime()) {
    throw new ApiError(400, "Joining date cannot be in the past");
  }

  const emailTaken = await prisma.user.findUnique({ where: { email: candidate.email.toLowerCase() } });
  if (emailTaken) throw new ApiError(409, "A user with this email already exists");

  const expiresAt = new Date(Date.now() + body.validDays * 24 * 60 * 60 * 1000);

  const letter = await renderOfferLetter({
    tenantId: auth.tenantId,
    recipientName: candidate.name,
    subjectId: candidate.id,
    validUntil: expiresAt,
    terms: {
      designation: body.designation,
      department: body.department,
      joiningDate: body.joiningDate,
      basicSalary: body.basicSalary,
      hra: body.hra,
      allowances: body.allowances,
      deductions: body.deductions
    }
  });

  let offer: JobOffer;
  try {
    offer = await prisma.$transaction(async (tx) => {
      const created = await tx.jobOffer.create({
        data: {
          tenantId: auth.tenantId,
          candidateId: candidate.id,
          designation: body.designation,
          department: body.department,
          joiningDate: body.joiningDate,
          basicSalary: body.basicSalary,
          hra: body.hra,
          allowances: body.allowances,
          deductions: body.deductions,
          token: createSecureToken(32),
          expiresAt,
          docNumber: letter.docNumber,
          verificationHash: letter.verificationHash,
          pdfUrl: letter.pdfUrl,
          createdById: auth.userId
        }
      });

      await tx.candidateEvent.create({
        data: {
          candidateId: candidate.id,
          type: "NOTE",
          actorId: auth.userId,
          body: `Offer sent: ${body.designation}, joining ${formatLongDate(body.joiningDate)}, net ${inr(netPay(created))}/month`
        }
      });

      return created;
    });
  } catch (error) {
    await discardOfferLetter(letter.pdfUrl);
    throw error;
  }

  const tenant = await prisma.tenant.findUnique({ where: { id: auth.tenantId }, select: { name: true } });
  const pdfName = `${offer.docNumber}.pdf`;
  const email = buildOfferEmail({
    candidateName: candidate.name,
    companyName: tenant?.name ?? "our company",
    offer,
    pdfName
  });

  const mail = await sendMail({
    tenantId: auth.tenantId,
    to: candidate.email,
    kind: "OFFER_LETTER",
    subject: email.subject,
    content: email.content,
    attachments: [{ filename: pdfName, content: letter.pdfBuffer, contentType: "application/pdf" }]
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "OFFER_SENT",
    entityType: "Candidate",
    entityId: candidate.id,
    metadata: { offerId: offer.id, docNumber: offer.docNumber, designation: offer.designation },
    ...ctx(req)
  });

  res.status(201).json({
    success: true,
    message: "Offer sent",
    data: { offer: serializeOffer(offer), emailStatus: mail.status }
  });
});

const getOwnedOffer = async (req: Request) => {
  const auth = (req as AuthRequest).user!;
  const offer = await prisma.jobOffer.findFirst({
    where: { id: getRequiredParam(req, "offerId"), tenantId: auth.tenantId },
    include: { candidate: true }
  });
  if (!offer) throw new ApiError(404, "Offer not found");
  return { auth, offer };
};

export const withdrawOffer = asyncHandler(async (req: Request, res: Response) => {
  const { auth, offer } = await getOwnedOffer(req);

  const result = await prisma.jobOffer.updateMany({
    where: { id: offer.id, status: "SENT" },
    data: { status: "WITHDRAWN", respondedAt: new Date() }
  });
  if (result.count === 0) {
    throw new ApiError(409, "Only an offer that is awaiting a response can be withdrawn");
  }

  await prisma.candidateEvent.create({
    data: {
      candidateId: offer.candidateId,
      type: "NOTE",
      actorId: auth.userId,
      body: "Offer withdrawn"
    }
  });

  await createAuditLog({
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: "OFFER_WITHDRAWN",
    entityType: "Candidate",
    entityId: offer.candidateId,
    metadata: { offerId: offer.id, docNumber: offer.docNumber },
    ...ctx(req)
  });

  const tenant = await prisma.tenant.findUnique({ where: { id: auth.tenantId }, select: { name: true } });
  await sendMail({
    tenantId: auth.tenantId,
    to: offer.candidate.email,
    kind: "OFFER_WITHDRAWN",
    subject: `Update on your offer from ${tenant?.name ?? "our company"}`,
    content: {
      heading: "Your offer has been withdrawn",
      paragraphs: [
        `The offer for ${offer.designation} that was shared with you is no longer valid, and the earlier link will stop working.`,
        "If a revised offer is being prepared, you will receive it separately."
      ]
    }
  });

  res.json({ success: true, message: "Offer withdrawn" });
});

export const resendOffer = asyncHandler(async (req: Request, res: Response) => {
  const { auth, offer } = await getOwnedOffer(req);

  if (effectiveStatus(offer) !== "SENT") {
    throw new ApiError(409, "Only an active offer can be resent. Send a new offer instead.");
  }

  const tenant = await prisma.tenant.findUnique({ where: { id: auth.tenantId }, select: { name: true } });
  const pdfName = `${offer.docNumber}.pdf`;
  const buffer = await fetchPdfBuffer(offer.pdfUrl);
  const email = buildOfferEmail({
    candidateName: offer.candidate.name,
    companyName: tenant?.name ?? "our company",
    offer,
    pdfName,
    reminder: true
  });

  const mail = await sendMail({
    tenantId: auth.tenantId,
    to: offer.candidate.email,
    kind: "OFFER_LETTER",
    subject: email.subject,
    content: email.content,
    attachments: buffer ? [{ filename: pdfName, content: buffer, contentType: "application/pdf" }] : undefined
  });

  await prisma.candidateEvent.create({
    data: { candidateId: offer.candidateId, type: "NOTE", actorId: auth.userId, body: "Offer email resent" }
  });

  res.json({ success: true, message: "Offer email resent", data: { emailStatus: mail.status } });
});

export const downloadOfferPdf = asyncHandler(async (req: Request, res: Response) => {
  const { offer } = await getOwnedOffer(req);
  await streamPdf(res, offer.pdfUrl, `${offer.docNumber}.pdf`, true);
});

/* ---------------------- candidate (public, by token) ---------------------- */

const getByToken = async (req: Request) => {
  const token = getRequiredParam(req, "token");
  const offer = await prisma.jobOffer.findUnique({
    where: { token },
    include: {
      candidate: { select: { name: true } },
      tenant: { select: { name: true, logoUrl: true } }
    }
  });
  if (!offer) throw new ApiError(404, "This offer link is not valid");
  return offer;
};

const blockedMessage: Record<EffectiveOfferStatus, string | null> = {
  SENT: null,
  ACCEPTED: "You have already accepted this offer.",
  DECLINED: "You have already declined this offer.",
  WITHDRAWN: "This offer has been withdrawn by the company.",
  EXPIRED: "This offer has expired. Please contact the company if you are still interested."
};

export const viewPublicOffer = asyncHandler(async (req: Request, res: Response) => {
  const offer = await getByToken(req);

  res.json({
    success: true,
    data: {
      company: offer.tenant,
      candidateName: offer.candidate.name,
      designation: offer.designation,
      department: offer.department,
      joiningDate: offer.joiningDate,
      basicSalary: money(offer.basicSalary),
      hra: money(offer.hra),
      allowances: money(offer.allowances),
      deductions: money(offer.deductions),
      netMonthly: netPay(offer),
      status: effectiveStatus(offer),
      expiresAt: offer.expiresAt,
      respondedAt: offer.respondedAt,
      documentNumber: offer.docNumber,
      verificationHash: offer.verificationHash
    }
  });
});

export const downloadPublicOfferPdf = asyncHandler(async (req: Request, res: Response) => {
  const offer = await getByToken(req);
  await streamPdf(res, offer.pdfUrl, `${offer.docNumber}.pdf`);
});

export const acceptOffer = asyncHandler(async (req: Request, res: Response) => {
  const offer = await getByToken(req);

  const blocked = blockedMessage[effectiveStatus(offer)];
  if (blocked) throw new ApiError(409, blocked);

  // Conditional update keeps a double click (or two tabs) from accepting twice.
  const result = await prisma.jobOffer.updateMany({
    where: { id: offer.id, status: "SENT", expiresAt: { gt: new Date() } },
    data: { status: "ACCEPTED", respondedAt: new Date() }
  });
  if (result.count === 0) throw new ApiError(409, "This offer can no longer be accepted");

  await prisma.candidateEvent.create({
    data: { candidateId: offer.candidateId, type: "NOTE", body: "Candidate accepted the offer" }
  });

  await createAuditLog({
    tenantId: offer.tenantId,
    action: "OFFER_ACCEPTED",
    entityType: "Candidate",
    entityId: offer.candidateId,
    metadata: { offerId: offer.id, docNumber: offer.docNumber },
    ...ctx(req)
  });

  await notifyRoles(offer.tenantId, ["SUPER_ADMIN", "HR_ADMIN"], {
    title: `${offer.candidate.name} accepted the offer`,
    body: `${offer.designation}. Ready to hire and onboard.`,
    link: "/recruitment",
    kind: "RECRUITMENT"
  });

  const candidate = await prisma.candidate.findUnique({
    where: { id: offer.candidateId },
    select: { email: true }
  });
  if (candidate) {
    await sendMail({
      tenantId: offer.tenantId,
      to: candidate.email,
      kind: "OFFER_ACCEPTED",
      subject: `Welcome to ${offer.tenant.name}: offer accepted`,
      content: {
        heading: "Thank you for accepting!",
        paragraphs: [
          `We have recorded your acceptance for the ${offer.designation} role at ${offer.tenant.name}.`,
          "The HR team will share your onboarding link shortly so you can confirm your details and set up your account."
        ],
        details: [
          { label: "Position", value: offer.designation },
          { label: "Joining date", value: formatLongDate(offer.joiningDate) }
        ]
      }
    });
  }

  res.json({ success: true, message: "Offer accepted" });
});

const declineBody = z.object({ reason: z.string().trim().max(500).optional() });

export const declineOffer = asyncHandler(async (req: Request, res: Response) => {
  const offer = await getByToken(req);
  const { reason } = declineBody.parse(req.body ?? {});

  const blocked = blockedMessage[effectiveStatus(offer)];
  if (blocked) throw new ApiError(409, blocked);

  const result = await prisma.jobOffer.updateMany({
    where: { id: offer.id, status: "SENT" },
    data: { status: "DECLINED", respondedAt: new Date(), declineReason: reason || null }
  });
  if (result.count === 0) throw new ApiError(409, "This offer can no longer be declined");

  await prisma.candidate.update({
    where: { id: offer.candidateId },
    data: {
      stage: "REJECTED",
      events: {
        create: [
          {
            type: "STAGE",
            fromStage: "OFFER",
            toStage: "REJECTED",
            body: `Candidate declined the offer${reason ? `: ${reason}` : ""}`
          }
        ]
      }
    }
  });

  await createAuditLog({
    tenantId: offer.tenantId,
    action: "OFFER_DECLINED",
    entityType: "Candidate",
    entityId: offer.candidateId,
    metadata: { offerId: offer.id, docNumber: offer.docNumber },
    ...ctx(req)
  });

  await notifyRoles(offer.tenantId, ["SUPER_ADMIN", "HR_ADMIN"], {
    title: `${offer.candidate.name} declined the offer`,
    body: reason || offer.designation,
    link: "/recruitment",
    kind: "RECRUITMENT"
  });

  res.json({ success: true, message: "Offer declined" });
});
