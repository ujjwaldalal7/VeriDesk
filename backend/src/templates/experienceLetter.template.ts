import {
  closingBlock,
  detailsCard,
  documentShell,
  escapeHtml,
  letterhead,
  titleBlock,
  type BaseDocumentData
} from "./documentBase.js";

interface ExperienceLetterTemplateData extends BaseDocumentData {
  employeeName: string;
  employeeCode: string;
  designation: string;
  department: string;

  joiningDate: string;
  lastWorkingDay: string;
}

export const experienceLetterTemplate = (data: ExperienceLetterTemplateData): string => {
  const company = escapeHtml(data.companyName);
  const name = escapeHtml(data.employeeName);

  const inner = `
${letterhead(data)}
${titleBlock("Employment", "Experience Certificate", `Issued to ${data.employeeName}`)}

<div class="prose">
  <p class="salutation">To whom it may concern,</p>
  <p>
    This is to certify that <strong>${name}</strong>, Employee ID
    <strong>${escapeHtml(data.employeeCode)}</strong>, was employed with
    <strong>${company}</strong> as <strong>${escapeHtml(data.designation)}</strong> in the
    <strong>${escapeHtml(data.department)}</strong> department.
  </p>
</div>

${detailsCard("Employment details", [
  ["Employee name", data.employeeName],
  ["Employee ID", data.employeeCode],
  ["Designation", data.designation],
  ["Department", data.department],
  ["Date of joining", data.joiningDate],
  ["Last working day", data.lastWorkingDay]
])}

<div class="prose">
  <p>
    During the period of employment, ${name} performed the assigned responsibilities and duties
    to the satisfaction of the organisation.
  </p>
  <p>
    We appreciate the contributions made during the tenure and wish ${name} success in all
    future endeavours.
  </p>
</div>`;

  return documentShell(
    data,
    `Experience Certificate - ${data.employeeName}`,
    inner,
    closingBlock(data, "Scan the QR code to independently verify this certificate through VeriDesk."),
    "Digitally generated and verifiable through VeriDesk."
  );
};
