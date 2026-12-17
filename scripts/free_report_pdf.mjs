// 配れる無料レポートの PDF を作る（2026-12-17。data/free-reports.json の1本ずつ）。
// 使い方：
//   node scripts/free_report_pdf.mjs <id>                 公開用。free-reports.json の pdf の場所（assets/dl/…）に書く。本文を直したら作り直してコミットする
//   node scripts/free_report_pdf.mjs <id> --out <file>    確認用の下見（draft でもよい）。佐藤さんの確認には /mnt/project-files/free-reports/ に書いて渡す
// 書体はメイリオ（2026-12-17 佐藤さんの指示）。作る機械にメイリオが無いと次の書体に落ちるので、Word に入っている meiryo.ttc・meiryob.ttc を ~/.fonts に入れてから作る（書体のファイルはリポジトリに置かない）。
// 本文は data/reports/free/<id>.html。class="matrix" の表（横に長い比較表）は小さな字にする。
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SITE = "https://satellite-to-decision.com/";
const args = process.argv.slice(2);
const id = args[0];
const oi = args.indexOf("--out");
const list = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "free-reports.json"), "utf8")).items;
const it = list.find((x) => x.id === id);
if (!it) { console.error("data/free-reports.json に id がありません:", id); process.exit(1); }
if (oi < 0 && !it.pdf) { console.error("free-reports.json に pdf の場所がありません（下見なら --out を付ける）"); process.exit(1); }
const SRC = path.join(ROOT, "data", "reports", "free", `${id}.html`);
const OUT = oi >= 0 ? path.resolve(args[oi + 1]) : path.join(ROOT, it.pdf);
const TITLE = it.title.replace(/（\d{4}年\d{1,2}月）$/, "");
const WHEN = it.date ? `${it.date.slice(0, 4)}年${Number(it.date.slice(5, 7))}月時点` : "";

const CSS = `
@page { size: A4; margin: 16mm 14mm 16mm; }
* { box-sizing: border-box; }
body { font-family: Meiryo, "メイリオ", "Hiragino Kaku Gothic ProN", "Hiragino Sans", "Helvetica Neue", Arial, "IPAGothic", "Noto Sans CJK JP", sans-serif; color: #1d2733; font-size: 10pt; line-height: 1.65; margin: 0; }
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
// 横に長い比較表だけ小さな字にする
body = body.replace(/<table class="matrix">/g, '<table class="mx">');

const html = `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>${TITLE}</title><style>${CSS}</style></head><body>
<div class="cover"><div class="brand">Satellite to Decision</div><h1>${TITLE}</h1><p>${WHEN}　Satellite to Decision 編集部</p></div>
${body}
<div class="foot">Satellite to Decision（${SITE}）。Web版は ${SITE}${it.path} 。社内での共有や印刷にもお使いください。</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html, { waitUntil: "load" });
fs.mkdirSync(path.dirname(OUT), { recursive: true });
await page.pdf({ path: OUT, format: "A4", printBackground: true, displayHeaderFooter: true,
  headerTemplate: "<span></span>",
  footerTemplate: '<div style="width:100%;font-size:7.5pt;color:#7a8696;text-align:center;font-family:Meiryo"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
  margin: { top: "16mm", bottom: "16mm", left: "14mm", right: "14mm" } });
await browser.close();
console.log("wrote", OUT);
