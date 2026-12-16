import { prisma } from "../lib/prisma.js";
import { ApiError } from "../utils/apiError.js";
import { createAuditLog } from "../utils/auditLog.js";
import { createSecureToken } from "../utils/tokens.js";
import { buildAppUrl, sendMail } from "./mail.service.js";

interface IssueInviteParams {
  tenantId: string;
  actorId: string;
  employeeId: string;
  email?: string;
  expiresInHours?: number;
  ipAddress?: string;
  userAgent?: string;
  /** Offer letter sent together with the invite (direct hires). */
  offerLetter?: { filename: string; content: Buffer };
}

/**
 * Creates a time-limited onboarding link for an INVITED/ONBOARDING employee,
 * moves them to ONBOARDING and emails the link (captured in the Mailbox when
 * no SMTP server is configured).
 */
export const issueOnboardingInvite = async ({
  tenantId,
  actorId,
  employeeId,
  email,
  expiresInHours = 48,
  ipAddress,
  userAgent,
  offerLetter
}: IssueInviteParams) => {
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, tenantId }
  });

  if (!employee) throw new ApiError(404, "Employee not found");
  if (employee.userId) throw new ApiError(400, "Employee account already exists");

  if (employee.status !== "INVITED" && employee.status !== "ONBOARDING") {
    throw new ApiError(
      400,
      "Onboarding invitation can only be created for an invited or onboarding employee"
    );
  }

  const inviteEmail = (email ?? employee.email)?.toLowerCase();
  if (!inviteEmail) {
    throw new ApiError(400, "Employee email is required to create an invitation");
  }

  const existingInvite = await prisma.onboardingInvite.findFirst({
    where: { employeeId: employee.id, isUsed: false, expiresAt: { gt: new Date() } }
  });
  if (existingInvite) {
    throw new ApiError(400, "An active onboarding invitation already exists for this employee");
  }

  const token = createSecureToken(32);
  const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);

  const invite = await prisma.$transaction(async (tx) => {
    const created = await tx.onboardingInvite.create({
      data: { tenantId, employeeId: employee.id, email: inviteEmail, token, expiresAt }
    });

    await tx.employee.update({
      where: { id: employee.id },
      data: { status: "ONBOARDING" }
    });

    return created;
  });

  await createAuditLog({
    tenantId,
    actorId,
    action: "ONBOARDING_INVITE",
    entityType: "Employee",
    entityId: employee.id,
    metadata: {
      employeeCode: employee.employeeCode,
      status: "ONBOARDING",
      source: "ONBOARDING_INVITE"
    },
    ipAddress,
    userAgent
  });

  const inviteUrl = buildAppUrl(`/onboarding/${invite.token}`);

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } });
  const company = tenant?.name ?? "the team";

  const mail = await sendMail({
    tenantId,
    to: inviteEmail,
    kind: "ONBOARDING_INVITE",
    subject: `Welcome to ${company}: complete your onboarding`,
    attachments: offerLetter
      ? [{ filename: offerLetter.filename, content: offerLetter.content, contentType: "application/pdf" }]
      : undefined,
    content: {
      preheader: "Your onboarding link is ready",
      heading: `Welcome aboard, ${employee.firstName}!`,
      paragraphs: [
        `You have been invited to join ${company} as ${employee.designation} in ${employee.department}.`,
        ...(offerLetter ? [`Your offer letter (${offerLetter.filename}) is attached to this email.`] : []),
        "Use the secure link below to confirm your details and set your password."
      ],
      details: [
        { label: "Employee code", value: employee.employeeCode },
        { label: "Joining date", value: employee.joiningDate.toDateString() },
        { label: "Link expires", value: expiresAt.toLocaleString("en-IN") }
      ],
      ctaLabel: "Start onboarding",
      ctaUrl: inviteUrl,
      footnote: "If you were not expecting this invitation, you can ignore this email."
    }
  });

  return { invite, inviteUrl, mail };
};
