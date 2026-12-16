import crypto from "node:crypto";
import QRCode from "qrcode";

import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../utils/apiError.js";
import { createSha256 } from "../utils/tokens.js";
import { offerLetterTemplate } from "../templates/offerLetter.template.js";
import { deletePdfFromCloudinary, uploadPdfToCloudinary } from "./cloudinary.service.js";
import { generatePdfFromHtml } from "./pdf.service.js";

export const formatLongDate = (date: Date): string =>
  date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  });

const inr = (value: number) => value.toLocaleString("en-IN");

export interface OfferTerms {
  designation: string;
  department: string;
  joiningDate: Date;
  basicSalary: number;
  hra: number;
  allowances: number;
  deductions: number;
}

export interface RenderedOfferLetter {
  docNumber: string;
  verificationHash: string;
  verificationUrl: string;
  pdfUrl: string;
  pdfBuffer: Buffer;
  issuedAt: string;
}

/**
 * Renders the branded, QR-verifiable offer letter PDF and uploads it. Works
 * for a candidate who is not an employee yet (employeeCode omitted) as well as
 * for an existing employee.
 */
export const renderOfferLetter = async (params: {
  tenantId: string;
  recipientName: string;
  employeeCode?: string;
  terms: OfferTerms;
  validUntil?: Date;
  /** Identity used in the hash so it is unique per offer. */
  subjectId: string;
}): Promise<RenderedOfferLetter> => {
  const tenant = await prisma.tenant.findUnique({ where: { id: params.tenantId } });
  if (!tenant) throw new ApiError(404, "Organization not found");

  const docNumber = `VS-${new Date().getFullYear()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const issuedAt = new Date().toISOString();
  const verificationHash = createSha256(
    [tenant.id, params.subjectId, "OFFER_LETTER", docNumber, issuedAt].join(":")
  );
  const verificationUrl = `${env.PUBLIC_APP_URL.replace(/\/$/, "")}/verify-doc/${verificationHash}`;

  const qrDataUrl = await QRCode.toDataURL(verificationUrl, {
    errorCorrectionLevel: "H",
    margin: 1,
    width: 300
  });

  const { terms } = params;
  const net = terms.basicSalary + terms.hra + terms.allowances - terms.deductions;

  const html = offerLetterTemplate({
    companyName: tenant.name,
    logoUrl: tenant.logoUrl,
    watermarkUrl: tenant.watermarkUrl,
    primaryColor: tenant.primaryColor,
    secondaryColor: tenant.secondaryColor,
    footerAddress: tenant.footerAddress,
    authorizedSignUrl: tenant.authorizedSignUrl,
    employeeName: params.recipientName,
    employeeCode: params.employeeCode,
    designation: terms.designation,
    department: terms.department,
    joiningDate: formatLongDate(terms.joiningDate),
    validUntil: params.validUntil ? formatLongDate(params.validUntil) : undefined,
    basicSalary: inr(terms.basicSalary),
    hra: inr(terms.hra),
    allowances: inr(terms.allowances),
    deductions: inr(terms.deductions),
    totalSalary: net.toFixed(2),
    documentNumber: docNumber,
    issueDate: formatLongDate(new Date()),
    verificationUrl,
    qrDataUrl
  });

  const pdfBuffer = await generatePdfFromHtml(html);
  const pdfUrl = await uploadPdfToCloudinary(pdfBuffer, docNumber);

  return { docNumber, verificationHash, verificationUrl, pdfUrl, pdfBuffer, issuedAt };
};

export const discardOfferLetter = (pdfUrl: string) => deletePdfFromCloudinary(pdfUrl);
