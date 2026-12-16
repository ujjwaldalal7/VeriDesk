import {
  closingBlock,
  detailsCard,
  documentShell,
  escapeHtml,
  letterhead,
  titleBlock,
  type BaseDocumentData
} from "./documentBase.js";

interface RelievingLetterTemplateData extends BaseDocumentData {
  employeeName: string;
  employeeCode: string;
  designation: string;
  department: string;

  joiningDate: string;
  resignationDate: string;
  lastWorkingDay: string;
}

export const relievingLetterTemplate = (data: RelievingLetterTemplateData): string => {
  const company = escapeHtml(data.companyName);
  const name = escapeHtml(data.employeeName);

  const inner = `
${letterhead(data)}
${titleBlock("Separation", "Relieving Letter", `Issued to ${data.employeeName}`)}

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
  ["Resignation date", data.resignationDate],
  ["Last working day", data.lastWorkingDay]
])}

<div class="prose">
  <p>
    This is to confirm that ${name} has been relieved from the services of ${company} with effect
    from <strong>${escapeHtml(data.lastWorkingDay)}</strong>.
  </p>
  <p>
    The resignation was accepted by the organisation, and all applicable exit formalities and
    departmental clearances have been completed.
  </p>
  <p>
    We thank ${name} for the services rendered during the tenure of employment and wish them
    success in all future endeavours.
  </p>
</div>`;

  return documentShell(
    data,
    `Relieving Letter - ${data.employeeName}`,
    inner,
    closingBlock(data, "Scan the QR code to independently verify this letter through VeriDesk."),
    "Digitally generated and verifiable through VeriDesk."
  );
};
