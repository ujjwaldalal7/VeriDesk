import { resolvePrimary } from "./brandColors.js";
interface EmailBrand {
  name: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
  footerAddress?: string | null;
}

export interface EmailContent {
  preheader?: string;
  heading: string;
  paragraphs: string[];
  details?: Array<{ label: string; value: string }>;
  ctaLabel?: string;
  ctaUrl?: string;
  footnote?: string;
}

const esc = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const safeColor = (value?: string | null) => resolvePrimary(value);

export const renderEmailHtml = (
  brand: EmailBrand,
  content: EmailContent
) => {
  const color = safeColor(brand.primaryColor);

  const details = content.details?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0;border:1px solid #e5e7eb;border-radius:12px;background:#f9fafb;">
        ${content.details
          .map(
            (row) => `<tr>
              <td style="padding:10px 16px;font-size:13px;color:#6b7280;width:38%;">${esc(row.label)}</td>
              <td style="padding:10px 16px;font-size:14px;color:#111827;font-weight:600;">${esc(row.value)}</td>
            </tr>`
          )
          .join("")}
      </table>`
    : "";

  const cta =
    content.ctaLabel && content.ctaUrl
      ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 8px;">
          <tr><td style="border-radius:10px;background:${color};">
            <a href="${esc(content.ctaUrl)}" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;">${esc(content.ctaLabel)}</a>
          </td></tr>
        </table>
        <p style="margin:12px 0 0;font-size:12px;color:#9ca3af;word-break:break-all;">Or paste this link into your browser:<br/>${esc(content.ctaUrl)}</p>`
      : "";

  const logo = brand.logoUrl
    ? `<img src="${esc(brand.logoUrl)}" alt="${esc(brand.name)}" height="32" style="display:block;max-height:32px;" />`
    : `<span style="font-size:18px;font-weight:700;color:#111827;">${esc(brand.name)}</span>`;

  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f3f4f6;font-family:Inter,Segoe UI,Arial,sans-serif;">
  <span style="display:none;opacity:0;height:0;overflow:hidden;">${esc(content.preheader ?? content.heading)}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
        <tr><td style="height:5px;background:${color};font-size:0;line-height:0;">&nbsp;</td></tr>
        <tr><td style="padding:24px 32px 0;">${logo}</td></tr>
        <tr><td style="padding:20px 32px 8px;">
          <h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:#111827;">${esc(content.heading)}</h1>
          ${content.paragraphs
            .map(
              (p) =>
                `<p style="margin:0 0 12px;font-size:15px;line-height:1.65;color:#374151;">${esc(p)}</p>`
            )
            .join("")}
          ${details}
          ${cta}
          ${content.footnote ? `<p style="margin:20px 0 0;font-size:13px;color:#6b7280;">${esc(content.footnote)}</p>` : ""}
        </td></tr>
        <tr><td style="padding:20px 32px 28px;border-top:1px solid #f3f4f6;font-size:12px;color:#9ca3af;">
          Sent by ${esc(brand.name)} via VeriDesk${brand.footerAddress ? ` · ${esc(brand.footerAddress)}` : ""}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
};

export const renderEmailText = (content: EmailContent) =>
  [
    content.heading,
    "",
    ...content.paragraphs,
    ...(content.details?.map((d) => `${d.label}: ${d.value}`) ?? []),
    content.ctaUrl ? `\n${content.ctaLabel ?? "Open"}: ${content.ctaUrl}` : "",
    content.footnote ? `\n${content.footnote}` : ""
  ]
    .filter((line) => line !== undefined)
    .join("\n");
