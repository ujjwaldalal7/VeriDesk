/**
 * Shared building blocks for every generated document (offer letter, payslip,
 * experience certificate, relieving letter). One stylesheet and a handful of
 * fragments keep the four documents visually identical and brand-aware.
 *
 * All values interpolated into HTML/CSS go through the helpers below.
 */
import { VERIDESK_MARK_DATA_URI } from "./brandMark.js";
import { DEFAULT_PRIMARY, DEFAULT_SECONDARY, resolvePrimary, resolveSecondary } from "./brandColors.js";


export interface BaseDocumentData {
  companyName: string;
  logoUrl?: string | null;
  watermarkUrl?: string | null;
  primaryColor: string;
  secondaryColor: string;
  footerAddress?: string | null;
  authorizedSignUrl?: string | null;
  documentNumber: string;
  issueDate: string;
  verificationUrl: string;
  qrDataUrl: string;
}

export const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Only well-formed hex colours reach the stylesheet. */
export const safeColor = (value: string | null | undefined, fallback: string): string =>
  value && HEX.test(value.trim()) ? value.trim() : fallback;

const hexToRgb = (hex: string): [number, number, number] => {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export const rgba = (hex: string, alpha: number): string => {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/** Image sources: http(s) URLs or data URIs only; everything else is dropped. */
const safeUrl = (value: string | null | undefined): string | null => {
  if (!value) return null;
  const v = value.trim();
  if (/^https?:\/\//i.test(v) || /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/i.test(v)) {
    return escapeHtml(v);
  }
  return null;
};

export const buildStyles = (primaryInput: string, secondaryInput: string): string => {
  const primary = safeColor(resolvePrimary(primaryInput), DEFAULT_PRIMARY);
  const secondary = safeColor(resolveSecondary(secondaryInput), DEFAULT_SECONDARY);

  return `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }

html, body { width: 210mm; background: #ffffff; }

body {
  font-family: "Inter", "Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif;
  color: #1e293b;
  font-size: 10pt;
  line-height: 1.55;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

.page {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 210mm;
  min-height: 296mm;
  overflow: hidden;
  background: #ffffff;
}

/* ---- brand band ---- */
.band {
  flex: none;
  height: 6mm;
  background: linear-gradient(90deg, ${primary} 0%, ${secondary} 100%);
}

.watermark {
  position: absolute;
  inset: 70mm 25mm 40mm 25mm;
  background-repeat: no-repeat;
  background-position: center;
  background-size: contain;
  opacity: 0.045;
  pointer-events: none;
}

.content {
  position: relative;
  flex: 1;
  padding: 8mm 20mm 0 20mm;
}

/* ---- letterhead ---- */
.letterhead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8mm;
  padding-bottom: 4.5mm;
  border-bottom: 1px solid #e2e8f0;
}

.brand { display: flex; align-items: center; gap: 4mm; min-width: 0; }

.logo {
  height: 14mm;
  max-width: 38mm;
  object-fit: contain;
}

.logo-fallback {
  width: 14mm;
  height: 14mm;
  border-radius: 3.2mm;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  font-size: 18pt;
  font-weight: 700;
  background: linear-gradient(135deg, ${primary}, ${secondary});
}

.company {
  font-family: Georgia, "Times New Roman", serif;
  font-size: 17pt;
  font-weight: 700;
  line-height: 1.2;
  color: #0f172a;
}

.meta { text-align: right; font-size: 8.5pt; color: #64748b; line-height: 1.5; flex-shrink: 0; }
.meta .ref {
  margin-top: 1mm;
  font-family: "Consolas", "SFMono-Regular", Menlo, monospace;
  font-size: 8.5pt;
  font-weight: 600;
  color: ${primary};
  letter-spacing: 0.02em;
}

/* ---- title ---- */
.title-block { margin: 6.5mm 0 5mm; }
.eyebrow {
  font-size: 8pt;
  font-weight: 700;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: ${primary};
}
h1 {
  margin-top: 1.5mm;
  font-family: Georgia, "Times New Roman", serif;
  font-size: 23pt;
  line-height: 1.15;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: #0f172a;
}
.title-sub { margin-top: 1.5mm; font-size: 10pt; color: #64748b; }
.title-rule {
  margin-top: 3mm;
  width: 22mm;
  height: 1.2mm;
  border-radius: 1mm;
  background: linear-gradient(90deg, ${primary}, ${secondary});
}

/* ---- prose ---- */
.prose p { margin-bottom: 3mm; color: #334155; }
.prose strong { color: #0f172a; font-weight: 600; }
.salutation { font-weight: 600; color: #0f172a; }

/* ---- detail card ---- */
.card {
  margin: 4mm 0 5mm;
  padding: 4mm 5.5mm;
  border: 1px solid ${rgba(primary, 0.18)};
  border-left: 1.2mm solid ${primary};
  border-radius: 2.5mm;
  background: ${rgba(primary, 0.045)};
  break-inside: avoid;
}
.card-title {
  margin-bottom: 3mm;
  font-size: 8pt;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: ${primary};
}
.grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 3mm 6mm; }
.grid.two { grid-template-columns: 1fr 1fr; }
.label { font-size: 7.5pt; letter-spacing: 0.08em; text-transform: uppercase; color: #64748b; }
.value { margin-top: 0.3mm; font-size: 10pt; font-weight: 600; color: #0f172a; }

/* ---- amounts table ---- */
table.amounts { width: 100%; border-collapse: collapse; margin: 3mm 0 4mm; font-size: 9.5pt; }
table.amounts thead { background: ${primary}; }
table.amounts th {
  padding: 2.2mm 3mm;
  border: 0;
  text-align: left;
  font-size: 7.5pt;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #ffffff;
}
table.amounts th:last-child, table.amounts td:last-child { text-align: right; }
table.amounts td { padding: 1.9mm 3mm; border-bottom: 1px solid #e2e8f0; color: #334155; }
table.amounts tr.sub td { font-weight: 600; color: #0f172a; background: #f8fafc; }
table.amounts tr.minus td:last-child { color: #b91c1c; }
table.amounts tr.total td {
  padding: 3mm 3mm;
  font-size: 11pt;
  font-weight: 700;
  color: #ffffff;
  border: 0;
  background: ${primary};
}

.net {
  margin: 5mm 0;
  padding: 4.5mm 6mm;
  border-radius: 3mm;
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: linear-gradient(120deg, ${primary}, ${secondary});
}
.net .net-label { font-size: 8pt; letter-spacing: 0.18em; text-transform: uppercase; opacity: 0.85; }
.net .net-amount { font-size: 22pt; font-weight: 700; letter-spacing: -0.01em; }

/* ---- verification + signature ---- */
.closing {
  flex: none;
  margin: 6mm 20mm 0;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8mm;
}

.verify {
  display: flex;
  align-items: center;
  gap: 4mm;
  max-width: 105mm;
  padding: 3.5mm 4.5mm;
  border: 1px solid #e2e8f0;
  border-radius: 2.5mm;
  background: #f8fafc;
}
.verify img { width: 21mm; height: 21mm; flex-shrink: 0; border-radius: 1.5mm; background: #fff; }
.verify .v-title { font-size: 7.5pt; font-weight: 700; letter-spacing: 0.16em; color: ${primary}; }
.verify .v-text { margin-top: 0.8mm; font-size: 8pt; line-height: 1.45; color: #475569; }
.verify .v-url { margin-top: 1mm; font-family: "Consolas", Menlo, monospace; font-size: 6.5pt; color: #64748b; word-break: break-all; }

.signature { width: 56mm; text-align: center; }
.signature img { height: 13mm; max-width: 52mm; object-fit: contain; }
.signature .space { height: 13mm; }
.signature .line { margin-top: 1.5mm; padding-top: 1.5mm; border-top: 1px solid #94a3b8; font-size: 9pt; font-weight: 600; color: #0f172a; }
.signature .sub { font-size: 8pt; color: #64748b; }

/* ---- footer ---- */
.footer {
  flex: none;
  margin: 6mm 20mm 8mm;
  padding-top: 2.5mm;
  border-top: 1px solid #e2e8f0;
  text-align: center;
  font-size: 7.5pt;
  line-height: 1.5;
  color: #94a3b8;
}
.footer strong { color: #475569; font-weight: 600; }
`;
};

/* ------------------------------ fragments -------------------------------- */

export const letterhead = (data: BaseDocumentData): string => {
  const company = escapeHtml(data.companyName);
  const logo = safeUrl(data.logoUrl);

  return `
<div class="letterhead">
  <div class="brand">
    ${
      logo
        ? `<img class="logo" src="${logo}" alt="${company} logo" />`
        : `<img class="logo" src="${VERIDESK_MARK_DATA_URI}" alt="VeriDesk" />`
    }
    <div class="company">${company}</div>
  </div>
  <div class="meta">
    <div>Issued ${escapeHtml(data.issueDate)}</div>
    <div class="ref">${escapeHtml(data.documentNumber)}</div>
  </div>
</div>`;
};

export const titleBlock = (eyebrow: string, title: string, subtitle?: string): string => `
<div class="title-block">
  <div class="eyebrow">${escapeHtml(eyebrow)}</div>
  <h1>${escapeHtml(title)}</h1>
  ${subtitle ? `<div class="title-sub">${escapeHtml(subtitle)}</div>` : ""}
  <div class="title-rule"></div>
</div>`;

export const detailsCard = (
  title: string,
  rows: Array<[label: string, value: string]>,
  columns: 2 | 3 = 3
): string => `
<div class="card">
  <div class="card-title">${escapeHtml(title)}</div>
  <div class="grid${columns === 2 ? " two" : ""}">
    ${rows
      .map(
        ([label, value]) =>
          `<div><div class="label">${escapeHtml(label)}</div><div class="value">${escapeHtml(value)}</div></div>`
      )
      .join("")}
  </div>
</div>`;

export const closingBlock = (data: BaseDocumentData, verifyText: string): string => {
  const sign = safeUrl(data.authorizedSignUrl);
  const company = escapeHtml(data.companyName);

  return `
<div class="closing">
  <div class="verify">
    <img src="${escapeHtml(data.qrDataUrl)}" alt="Verification QR code" />
    <div>
      <div class="v-title">VERIFY AUTHENTICITY</div>
      <div class="v-text">${escapeHtml(verifyText)}</div>
      <div class="v-url">${escapeHtml(data.verificationUrl)}</div>
    </div>
  </div>
  <div class="signature">
    ${sign ? `<img src="${sign}" alt="Authorised signature" />` : `<div class="space"></div>`}
    <div class="line">Authorised Signatory</div>
    <div class="sub">${company}</div>
  </div>
</div>`;
};

export const footer = (data: BaseDocumentData, note: string): string => `
<div class="footer">
  <strong>${escapeHtml(data.companyName)}</strong>${data.footerAddress ? ` &nbsp;·&nbsp; ${escapeHtml(data.footerAddress)}` : ""}<br />
  ${escapeHtml(note)}
</div>`;

/** Wraps fragments into a complete A4 document. */
export const documentShell = (data: BaseDocumentData, title: string, inner: string, closing: string, note: string): string => {
  const watermark = safeUrl(data.watermarkUrl);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(title)}</title>
<style>${buildStyles(data.primaryColor, data.secondaryColor)}</style>
</head>
<body>
<div class="page">
  <div class="band"></div>
  ${watermark ? `<div class="watermark" style="background-image: url('${watermark}');"></div>` : ""}
  <div class="content">
    ${inner}
  </div>
  ${closing}
  ${footer(data, note)}
</div>
</body>
</html>`;
};
