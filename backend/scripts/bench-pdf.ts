// Times the PDF render step:  npx tsx scripts/bench-pdf.ts
import * as pdf from "../src/services/pdf.service.js";

const html = `<html><body style="font-family:sans-serif"><h1>Payslip</h1>
<table border="1">${"<tr><td>Basic salary</td><td>60,000</td></tr>".repeat(25)}</table></body></html>`;

const time = async (work: () => Promise<unknown>) => {
  const start = performance.now();
  await work();
  return performance.now() - start;
};

const single: number[] = [];
for (let i = 0; i < 8; i += 1) single.push(await time(() => pdf.generatePdfFromHtml(html)));
single.sort((a, b) => a - b);

const burst = await time(() =>
  Promise.all(Array.from({ length: 8 }, () => pdf.generatePdfFromHtml(html)))
);

console.log(`median single render: ${Math.round((single[3]! + single[4]!) / 2)} ms`);
console.log(`8 renders at once:    ${Math.round(burst)} ms`);

await (pdf as { closePdfBrowser?: () => Promise<void> }).closePdfBrowser?.();
