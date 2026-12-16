import {
  closingBlock,
  detailsCard,
  documentShell,
  escapeHtml,
  letterhead,
  titleBlock,
  type BaseDocumentData
} from "./documentBase.js";

interface OfferLetterTemplateData extends BaseDocumentData {
  employeeName: string;
  employeeCode?: string;
  /** Offer expiry shown to a candidate who has not accepted yet. */
  validUntil?: string;
  designation: string;
  department: string;

  joiningDate: string;

  basicSalary: string;
  hra: string;
  allowances: string;
  deductions: string;
  totalSalary: string;
}

export const offerLetterTemplate = (data: OfferLetterTemplateData): string => {
  const company = escapeHtml(data.companyName);
  const name = escapeHtml(data.employeeName);
  const designation = escapeHtml(data.designation);
  const department = escapeHtml(data.department);
  const joining = escapeHtml(data.joiningDate);

  const inner = `
${letterhead(data)}
${titleBlock("Employment", "Offer Letter")}

<div class="prose">
  <p class="salutation">Dear ${name},</p>
  <p>
    We are delighted to offer you the position of <strong>${designation}</strong> in the
    <strong>${department}</strong> department at <strong>${company}</strong>. We are confident
    that your skills and experience will make a valuable contribution to our organisation, and
    we look forward to having you on the team.
  </p>
</div>

${detailsCard("Offer details", [
  ["Employee name", data.employeeName],
  ...(data.employeeCode ? ([["Employee ID", data.employeeCode]] as Array<[string, string]>) : []),
  ["Designation", data.designation],
  ["Department", data.department],
  ["Date of joining", data.joiningDate],
  ...(data.validUntil ? ([["Offer valid until", data.validUntil]] as Array<[string, string]>) : [])
])}

<table class="amounts">
  <thead><tr><th>Compensation (monthly)</th><th>Amount (INR)</th></tr></thead>
  <tbody>
    <tr><td>Basic salary</td><td>${data.basicSalary}</td></tr>
    <tr><td>House rent allowance (HRA)</td><td>${data.hra}</td></tr>
    <tr><td>Other allowances</td><td>${data.allowances}</td></tr>
    <tr class="minus"><td>Deductions</td><td>${data.deductions}</td></tr>
    <tr class="total"><td>Net monthly compensation</td><td>${data.totalSalary}</td></tr>
  </tbody>
</table>

<div class="prose">
  <p>
    Your date of joining will be <strong>${joining}</strong>. Please complete the required
    onboarding formalities before joining. This offer is subject to the terms and conditions of
    employment applicable to your position and to the successful completion of the
    organisation's onboarding requirements.
  </p>
  <p>We welcome you to ${company} and wish you a successful and rewarding career with us.</p>
</div>`;

  return documentShell(
    data,
    `Offer Letter - ${data.employeeName}`,
    inner,
    closingBlock(data, "Scan the QR code to independently verify this document through VeriDesk."),
    "Digitally generated and verifiable through VeriDesk."
  );
};
