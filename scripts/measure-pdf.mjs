import { performance } from "node:perf_hooks";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

// Mirrors src/pdf/slide.ts timing (bundled path); keep in sync for local bench.
const ESV_ATTRIBUTION =
  "Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved. ESV Text Edition: 2025. www.esv.org";

async function build(canonical, passage) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([792, 612]);
  const serif = await doc.embedFont(StandardFonts.TimesRoman);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  page.drawRectangle({
    x: 0,
    y: 0,
    width: 792,
    height: 612,
    color: rgb(247 / 255, 244 / 255, 239 / 255),
  });
  page.drawText(canonical, { x: 56, y: 540, size: 22, font: bold });
  page.drawText(passage.slice(0, 800), { x: 56, y: 480, size: 18, font: serif, maxWidth: 680 });
  page.drawText(ESV_ATTRIBUTION.slice(0, 200), { x: 56, y: 40, size: 8, font: sans, maxWidth: 680 });
  return doc.save();
}

const samples = [];
for (let i = 0; i < 5; i++) {
  const t0 = performance.now();
  const bytes = await build(
    "Romans 8:1-4",
    "[1] There is therefore now no condemnation for those who are in Christ Jesus. [2] For the law of the Spirit of life has set you free in Christ Jesus from the law of sin and death. [3] For God has done what the law, weakened by the flesh, could not do. [4] in order that the righteous requirement of the law might be fulfilled in us, who walk not according to the flesh but according to the Spirit.",
  );
  samples.push({ ms: performance.now() - t0, bytes: bytes.byteLength });
}
console.log(JSON.stringify({ samples, avgMs: samples.reduce((s, x) => s + x.ms, 0) / samples.length }, null, 2));
