// 会員プランの「すぐ使える資料」の PDF を作る（2026-12-14 佐藤さんの依頼）。
// 使い方：python scripts/build.py のあと  node scripts/downloads.mjs
//   _site/assets/outline.js（目次）、data/market-map.json、data/reports/transport-summary.html から作り、assets/dl/ に書く。
//   中身はどれも公開している範囲（目次・ステップの題名と要点・用語集・業界別レポートの無料の要約版・事業者の地図の一部）だけ。会員の章の本文は入れない。
//   章・用語集・要約版を直したら、作り直してコミットする。
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = path.join(ROOT, "assets", "dl");
fs.mkdirSync(OUT, { recursive: true });

globalThis.window = {};
const outlineSrc = fs.readFileSync(path.join(ROOT, "_site", "assets", "outline.js"), "utf8");
new Function("window", outlineSrc)(globalThis.window);
const O = globalThis.window.OUTLINE;
const MAP = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "market-map.json"), "utf8"));
const SUMMARY = fs.readFileSync(path.join(ROOT, "data", "reports", "transport-summary.html"), "utf8");
const SITE = "https://satellite-to-decision.com/";
const today = "2026年12月14日版";
const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const CSS = `
@page { size: A4; margin: 16mm 14mm 16mm; }
* { box-sizing: border-box; }
body { font-family: "Hiragino Kaku Gothic ProN", "Hiragino Sans", "Helvetica Neue", Arial, Meiryo, "IPAGothic", sans-serif; color: #1d2733; font-size: 10.5pt; line-height: 1.6; margin: 0; }
header { border-bottom: 3px solid #12314f; padding-bottom: 6px; margin-bottom: 12px; }
header .brand { color: #1f5f99; font-size: 9pt; font-weight: 700; letter-spacing: .04em; }
h1 { color: #12314f; font-size: 17pt; margin: 2px 0 4px; }
header p { margin: 0; color: #4a5868; font-size: 9.5pt; }
h2 { color: #12314f; font-size: 12.5pt; border-left: 5px solid #e0a21b; padding-left: 8px; margin: 16px 0 6px; break-after: avoid; }
h3 { color: #1f5f99; font-size: 11pt; margin: 10px 0 4px; break-after: avoid; }
table { width: 100%; border-collapse: collapse; margin: 4px 0 8px; }
th, td { border: 1px solid #c9d3de; padding: 3px 6px; vertical-align: top; text-align: left; }
th { background: #eef3f8; color: #12314f; font-weight: 700; }
tr { break-inside: avoid; }
.box { display: inline-block; width: 11px; height: 11px; border: 1.4px solid #12314f; border-radius: 2px; vertical-align: -1px; }
.muted { color: #5b6878; font-size: 9pt; }
.foot { margin-top: 14px; padding-top: 6px; border-top: 1px solid #c9d3de; color: #5b6878; font-size: 8.5pt; }
.fill { display: inline-block; min-width: 120px; border-bottom: 1px solid #1d2733; }
`;
const page = (title, lead, body) => `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>
<header><div class="brand">Satellite to Decision　サテライトデータビジネス検定 対策講座（運営：Spacify合同会社）</div><h1>${esc(title)}</h1><p>${lead}</p></header>
${body}
<div class="foot">${today}。講座は ${SITE} 。この資料は、ご自身の学習と社内での共有にお使いください。</div></body></html>`;

const chapters = O.chapters.filter((c) => c.kind === "chapter" || (c.steps || []).length);
const subj = (n) => O.subjects.find((s) => s.no === n) || { title: "" };

// 1. 学習計画表（1日の分数ごとに、ステップを日に割り振る）
function plan(perDay) {
  const days = [];
  let cur = null;
  for (const c of chapters) for (const s of c.steps || []) {
    const m = s.min || 5;
    if (!cur || cur.min + m > perDay) { cur = { min: 0, items: [] }; days.push(cur); }
    cur.min += m; cur.items.push(`第${c.no}章 ${s.title}`);
  }
  return days;
}
function planPage() {
  const total = chapters.reduce((a, c) => a + (c.steps || []).reduce((b, s) => b + (s.min || 5), 0), 0);
  const steps = chapters.reduce((a, c) => a + (c.steps || []).length, 0);
  const block = (perDay) => {
    const d = plan(perDay);
    return `<h2>1日${perDay}分で進める（${d.length}日。最後に模擬試験）</h2><table><thead><tr><th style="width:9%">日目</th><th style="width:14%">予定の日</th><th>学ぶステップ</th><th style="width:8%">分</th><th style="width:7%">済</th></tr></thead><tbody>
${d.map((x, i) => `<tr><td>${i + 1}</td><td></td><td>${x.items.map(esc).join("<br>")}</td><td>${x.min}</td><td><span class="box"></span></td></tr>`).join("\n")}
<tr><td>${d.length + 1}</td><td></td><td>模擬試験（約50問・60分）。間違えた問題の章に戻る</td><td>60</td><td><span class="box"></span></td></tr></tbody></table>`;
  };
  return page("学習計画表（試験日から逆算する）",
    `第1章から第11章まで、${steps}ステップ・約${Math.round(total / 60)}時間（各ステップの目安の分数の合計）。1日に使える時間を選び、「予定の日」に日付を書き込んで使います。第1〜2章は無料、第3章からは会員の章です。`,
    `<p>試験日：<span class="fill"></span>　始める日：<span class="fill"></span>　1日に使える時間：<span class="fill"></span></p>
<p class="muted">次回の試験の日程は、検定の運営団体の発表をご確認ください（講座の exam/ のページにもまとめています）。</p>
${block(30)}<div style="break-before:page"></div>${block(15)}`);
}

// 2. 6科目の要点チェックリスト
function checkPage() {
  let html = "";
  for (const s of O.subjects) {
    const cs = chapters.filter((c) => c.subject === s.no);
    if (!cs.length) continue;
    html += `<h2>科目${s.no}　${esc(s.title)}</h2><p class="muted">ねらい：${esc(s.goal)}</p>`;
    for (const c of cs) {
      html += `<h3>第${c.no}章　${esc(c.title)}</h3>${c.skill ? `<p class="muted">この章で：${esc(c.skill)}</p>` : ""}<table><tbody>
${(c.steps || []).filter((x) => x.kind === "read").map((x) => `<tr><td style="width:5%"><span class="box"></span></td><td style="width:32%"><b>${esc(x.title)}</b></td><td>${esc(x.lead || "")}</td></tr>`).join("\n")}</tbody></table>`;
    }
  }
  return page("6科目の要点チェックリスト",
    "講座の各ステップの要点を1行ずつ並べました。人に説明できたら□に印を付けます。印の付かない行のステップに戻ると、復習の順番が決まります。",
    html);
}

// 3. 用語集
function glossaryPage() {
  const byCh = {};
  for (const g of O.glossary) (byCh[g.ch] = byCh[g.ch] || []).push(g);
  let html = "";
  for (const c of chapters) {
    const gs = byCh[c.id];
    if (!gs) continue;
    html += `<h2>第${c.no}章　${esc(c.title)}</h2><table><tbody>${gs.map((g) => `<tr><td style="width:5%"><span class="box"></span></td><th style="width:24%">${esc(g.term)}</th><td>${esc(g.summary)}</td></tr>`).join("")}</tbody></table>`;
  }
  return page(`用語集（${O.glossary.length}語）`,
    "シラバスのキーワードを一言で説明したものです。覚えた言葉の□に印を付けます。くわしい説明は、講座のそれぞれの章で読めます。",
    html);
}

// 4. 業界別レポート 鉄道 要約版（無料で公開している要約版）
function summaryPage() {
  return page("業界別レポート 鉄道会社向け（要約版）",
    "「鉄道会社向け 衛星データ利活用レポート」の無料の要約版です。担当業界でどう使われているかを知り、検定の「社会への価値」「ビジネス環境」の具体例として読めます。",
    `<div style="font-size:10pt">${SUMMARY}</div>`);
}

// 5. 事業者の地図（一部）と、無料で使える公的なデータ
function mapPage() {
  return page("衛星データの事業者の地図（一部）",
    "業界をまたぐ衛星データの事業者を、種類ごとに並べました（順位なし。各種類の一部だけを載せています）。検定の「ビジネス環境」「プラットフォーム」で、どの種類の会社が何を担うかを整理するときに使います。",
    `<table><thead><tr><th style="width:28%">種類</th><th>事業者・データの例</th></tr></thead><tbody>
${MAP.groups.map((g) => `<tr><th>${esc(g.name)}</th><td>${g.show.map(esc).join("、")}${g.more ? " など" : ""}</td></tr>`).join("\n")}</tbody></table>
<p class="muted">出典は各社の公開情報（2026年12月時点）。特定の事業者をすすめるものではありません。業界ごとの事業者の地図の全体は、業界別レポートに入っています。</p>
<h2>使い方</h2><p>1. 種類ごとに「この種類の会社は、データの流れのどこを担うか」を一言で書いてみる。<br>2. 担当業界の事例を読むとき、出てくる会社がどの種類かを当てはめる。<br>3. 講座の第8章（宇宙産業の構造と市場）・第11章（プラットフォームと調達）で答え合わせをする。</p>`);
}

export const FILES = [
  ["sdb-study-plan.pdf", planPage],
  ["sdb-checklist.pdf", checkPage],
  ["sdb-glossary.pdf", glossaryPage],
  ["report-transport-summary.pdf", summaryPage],
  ["eo-company-map.pdf", mapPage],
];

const browser = await chromium.launch();
const p = await browser.newPage();
for (const [name, fn] of FILES) {
  await p.setContent(fn(), { waitUntil: "load" });
  await p.pdf({ path: path.join(OUT, name), format: "A4", printBackground: true,
    displayHeaderFooter: true, headerTemplate: "<span></span>",
    footerTemplate: `<div style="font-size:7px;width:100%;text-align:center;color:#888"><span class="pageNumber"></span> / <span class="totalPages"></span></div>` });
  console.log(name, fs.statSync(path.join(OUT, name)).size);
}
await browser.close();
