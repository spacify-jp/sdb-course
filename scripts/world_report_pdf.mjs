// 世界の宇宙産業レポートの PDF を作る（2026-12-17 佐藤さんの依頼「ダウンロード可能にして。誰でも」）。
// 使い方：node scripts/world_report_pdf.mjs
//   data/reports/world-space-industry.html から assets/dl/world-space-industry-2026-12.pdf を作る。本文を直したら作り直してコミットする。
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SRC = path.join(ROOT, "data", "reports", "world-space-industry.html");
const OUT = path.join(ROOT, "assets", "dl", "world-space-industry-2026-12.pdf");
const SITE = "https://satellite-to-decision.com/";
const TITLE = "世界の宇宙産業の構造的課題　国・地域別レポート";

const CSS = `
@page { size: A4; margin: 16mm 14mm 16mm; }
* { box-sizing: border-box; }
body { font-family: "Hiragino Kaku Gothic ProN", "Hiragino Sans", "Helvetica Neue", Arial, Meiryo, "IPAGothic", "Noto Sans CJK JP", sans-serif; color: #1d2733; font-size: 10pt; line-height: 1.65; margin: 0; }
.cover { border-bottom: 3px solid #12314f; padding-bottom: 8px; margin-bottom: 14px; }
.cover .brand { color: #1f5f99; font-size: 10pt; font-weight: 700; letter-spacing: .06em; }
h1 { color: #12314f; font-size: 18pt; margin: 4px 0 4px; line-height: 1.35; }
.cover p { margin: 0; color: #4a5868; font-size: 9.5pt; }
h2 { color: #12314f; font-size: 13pt; border-left: 5px solid #e0a21b; padding-left: 8px; margin: 18px 0 6px; break-after: avoid; }
h3 { color: #1f5f99; font-size: 11pt; margin: 12px 0 4px; break-after: avoid; }
p { margin: 0 0 6px; }
a { color: #1f5f99; text-decoration: none; }
table { width: 100%; border-collapse: collapse; margin: 4px 0 10px; font-size: 8.8pt; }
th, td { border: 1px solid #c9d3de; padding: 3px 5px; vertical-align: top; text-align: left; }
th { background: #eef3f8; color: #12314f; font-weight: 700; }
tr { break-inside: avoid; }
table:not(.mx) td:first-child { width: 7.5em; }
table.mx { font-size: 7.6pt; } table.mx td, table.mx th { padding: 2px 3px; text-align: center; } table.mx td:first-child { text-align: left; }
.point { border: 1.5px solid #e0a21b; border-radius: 6px; padding: 8px 12px; margin: 10px 0 12px; background: #fffaf0; }
.point .lb { display: block; color: #9a6a00; font-weight: 700; font-size: 9.5pt; margin-bottom: 4px; }
.foot { margin-top: 14px; padding-top: 6px; border-top: 1px solid #c9d3de; color: #5b6878; font-size: 8.5pt; }
`;

let body = fs.readFileSync(SRC, "utf8");
// 比較表（2つ目の表）だけ小さな字にする
let n = 0;
body = body.replace(/<table>/g, (m) => (++n === 2 ? '<table class="mx">' : m));

const html = `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>${TITLE}</title><style>${CSS}</style></head><body>
<div class="cover"><div class="brand">Satellite to Decision</div><h1>${TITLE}</h1><p>2026年12月時点　Satellite to Decision 編集部</p></div>
${body}
<div class="foot">Satellite to Decision（${SITE}）。Web版は ${SITE}reports/world/ 。社内での共有や印刷にもお使いください。</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html, { waitUntil: "load" });
fs.mkdirSync(path.dirname(OUT), { recursive: true });
await page.pdf({ path: OUT, format: "A4", printBackground: true, displayHeaderFooter: true,
  headerTemplate: "<span></span>",
  footerTemplate: '<div style="width:100%;font-size:7.5pt;color:#7a8696;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
  margin: { top: "16mm", bottom: "16mm", left: "14mm", right: "14mm" } });
await browser.close();
console.log("wrote", path.relative(ROOT, OUT));
