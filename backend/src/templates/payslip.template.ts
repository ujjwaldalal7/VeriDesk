import {
  closingBlock,
  detailsCard,
  documentShell,
  escapeHtml,
  letterhead,
  titleBlock,
  type BaseDocumentData
} from "./documentBase.js";

interface PayslipTemplateData extends BaseDocumentData {
  employeeName: string;
  employeeCode: string;
  designation: string;
  department: string;

  monthYear: string;

  basicSalary: string;
  hra: string;
  allowances: string;
  deductions: string;
  grossSalary: string;
  netSalary: string;
}

export const payslipTemplate = (data: PayslipTemplateData): string => {
  const inner = `
${letterhead(data)}
${titleBlock("Salary statement", "Payslip", `For ${data.monthYear}`)}

${detailsCard("Employee", [
  ["Employee name", data.employeeName],
  ["Employee ID", data.employeeCode],
  ["Pay period", data.monthYear],
  ["Designation", data.designation],
  ["Department", data.department]
])}

<table class="amounts">
  <thead><tr><th>Earnings</th><th>Amount (INR)</th></tr></thead>
  <tbody>
    <tr><td>Basic salary</td><td>${data.basicSalary}</td></tr>
    <tr><td>House rent allowance (HRA)</td><td>${data.hra}</td></tr>
    <tr><td>Other allowances</td><td>${data.allowances}</td></tr>
    <tr class="sub"><td>Gross earnings</td><td>${data.grossSalary}</td></tr>
  </tbody>
</table>

<table class="amounts" style="margin-top: 0;">
  <thead><tr><th>Deductions</th><th>Amount (INR)</th></tr></thead>
  <tbody>
    <tr class="minus"><td>Total deductions</td><td>- ${data.deductions}</td></tr>
  </tbody>
</table>

<div class="net">
  <div>
    <div class="net-label">Net pay</div>
    <div style="font-size: 8.5pt; opacity: 0.85;">${escapeHtml(data.monthYear)}</div>
  </div>
  <div class="net-amount">INR ${data.netSalary}</div>
</div>`;

  return documentShell(
    data,
    `Payslip - ${data.employeeName} - ${data.monthYear}`,
    inner,
    closingBlock(data, "Scan the QR code to verify this payslip through VeriDesk."),
    "This is a digitally generated and verifiable payslip."
  );
};
