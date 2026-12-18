// 業界別レポートを読む画面（reports/read/?id=<業界>）。2026-12-10 から、検定対策講座と同じ学習画面（learn/engine.js）で読む。
// 本文（運営者が書いた HTML）を見出し（h2）ごとに区切って、1つの章のステップにする。白の背景で、連続学習日数は出さない。
// 本文は月額の会員か、そのレポートを買った人にだけ Supabase から渡る（S2D.auth.loadPaid）。
// ?sample=1 なら、無料の要約版（reports/<id>/body.html）を同じ画面で読む（ログインは要らない）。
(function(){
"use strict";
const ROOT = document.body.dataset.root || "../../";
const q = new URLSearchParams(location.search);
const id = (q.get("id") || "").toLowerCase(), sample = q.get("sample") === "1";
const meta = (window.REPORTS || {})[id];
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]));
const view = document.getElementById("view");
const crumb = document.getElementById("crumb");
const say = html => { view.innerHTML = `<div class="prose">${html}</div><div class="actions"><a class="btn ghost" href="${ROOT}reports/">← レポートの一覧</a></div>`; };
crumb.innerHTML = `<a href="${ROOT}reports/">業界別レポート</a><b>${esc(meta ? meta.title : "レポートを読む")}</b>`;
view.innerHTML = `<p class="note">読み込んでいます…</p>`;

if (!/^[a-z0-9-]{2,30}$/.test(id) || !meta) { say("<p>レポートが見つかりません。</p>"); return; }

const getBody = async () => {
  if (sample) {
    const r = await fetch(`${ROOT}reports/${id}/body.html`);
    if (!r.ok) throw new Error("nosample");
    return r.text();
  }
  const A = window.S2D && S2D.auth;
  if (!A) throw new Error("noauth");
  await A.ready;
  if (!A.user) { const e = new Error("login"); e.login = true; throw e; }
  return A.loadPaid("report-" + id);   // 会員でも買った人でもなければ、ここで失敗する
};

// 見出し（h2）ごとにステップへ。最初の見出しより前の文は「はじめに」にする
function split(html){
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  const steps = []; let cur = null;
  [...root.childNodes].forEach(n => {
    if (n.nodeType === 1 && n.tagName === "H2") { cur = {title: n.textContent.trim(), nodes: []}; steps.push(cur); return; }
    if (!cur) { if (n.nodeType === 3 && !n.textContent.trim()) return; cur = {title: "はじめに", nodes: []}; steps.push(cur); }
    cur.nodes.push(n);
  });
  return steps.map((s, i) => {
    const box = doc.createElement("div"); s.nodes.forEach(n => box.appendChild(n));
    const len = box.textContent.replace(/\s+/g, "").length;
    return {id: "s" + (i + 1), title: s.title, min: Math.max(1, Math.round(len / 500)), fig: null, lead: "", body: box.innerHTML, checks: []};
  });
}

// 本文をテキストにして保存する（本人の利用の範囲。利用規約 第14条の4）
function saveText(html){
  const doc = new DOMParser().parseFromString(`<article>${html}</article>`, "text/html");
  const lines = [];
  doc.querySelectorAll("h1,h2,h3,h4,p,li,tr,figcaption,blockquote").forEach(n => {
    if (n.closest("li") && n.tagName !== "LI") return;
    const t = n.tagName === "TR" ? [...n.children].map(c => c.textContent.trim()).join(" | ") : n.textContent.trim();
    if (!t) return;
    lines.push(({H1: "# ", H2: "## ", H3: "### ", H4: "#### ", LI: "- "}[n.tagName] || "") + t);
  });
  const txt = `# ${meta.title}\n\n` + lines.join("\n\n") + `\n\n---\n出典は Satellite to Decision 業界別 衛星データ利活用レポート（${id}）。${sample ? "無料の要約版。" : "購入した本人の利用に限ります。"}\n`;
  const u = URL.createObjectURL(new Blob([txt], {type: "text/markdown;charset=utf-8"}));
  const a = document.createElement("a"); a.href = u; a.download = `report-${id}${sample ? "-summary" : ""}.md`; a.click();
  setTimeout(() => URL.revokeObjectURL(u), 2000);
}

getBody().then(html => {
  const steps = split(html);
  if (!steps.length) throw new Error("empty");
  const tools = `<p class="rp-tools"><button type="button" class="btn ghost" data-rp-txt>テキストで保存（AI に読ませる用）</button><button type="button" class="btn ghost" data-rp-print>印刷・PDFで保存</button></p>`;
  const last = steps[steps.length - 1];
  last.after = sample
    ? `<h3>全文は、会員プラン・法人版で読めます</h3><p>市況の一覧、価格の目安、導入の進め方、出典の一覧を含む全文は、会員プラン（月額1,480円・税込。全講座見放題）と、社内で共有できる法人版（お見積もり）で読めます。</p><p><a class="btn warm" href="${ROOT}my/plan/">会員プランを見る</a></p>${tools}`
    : `<p>おつかれさまでした。最後まで読みました。</p>${tools}`;
  window.COURSE = {
    title: meta.title, subtitle: sample ? "無料の要約版" : "", single: true, markOnView: true,
    // 「この見出しについて AI に聞く」の行き先（learn/engine.js の askAI。索引 ai_chunks の url と同じ）
    ai: {url: sample ? `reports/${id}/` : `reports/read/?id=${id}`, kind: "レポート", title: s => `${meta.title} ${s.title}`, label: "この見出しについてサットAIに聞く"}, home: "reports/", homeLabel: "レポートの一覧",
    lead: "", subjects: [], site: {operator: "運営会社　Spacify合同会社（Satellite to Decision）"},
    disclaimer: (sample ? "<b>無料の要約版です。</b>" : "<b>ご購入者・会員・業界の方として受け取った方の、ご本人の利用に限ります。</b>社内で共有するときは法人版をご利用ください。") +
      "見出しごとに区切って読めます。読んだ所は、このブラウザに記録されます。特定の事業者をすすめるものではありません。" + tools,
    chapters: [{id: "ch01", no: 1, title: meta.title, sections: steps.map(s => s.title)}],
    footer: `<nav><a href="${ROOT}reports/">業界別レポートの一覧</a><a href="${ROOT}articles/">市場を読む</a><a href="${ROOT}business/?plan=explain&amp;item=report_corp&amp;about=${encodeURIComponent(meta.ind || "")}#quote">法人版のお見積り</a><a href="${ROOT}feedback/?from=report-${esc(id)}">このレポートへのご意見</a><a href="${ROOT}terms/#report">利用規約</a><a href="${ROOT}privacy/">プライバシーポリシー</a><a href="${ROOT}contact/">お問い合わせ</a></nav><p>運営会社　Spacify合同会社（Satellite to Decision）</p>`,
  };
  window.SDB_PRELOAD = [{id: "ch01", no: 1, title: meta.title, skill: "", storageKey: `sdb-report-${id}${sample ? "-sample" : ""}-v1`, steps, test: [], noSources: true}];
  if (!/^#ch01/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search + "#ch01");
  document.addEventListener("click", e => {
    if (e.target.closest("[data-rp-txt]")) saveText(html);
    if (e.target.closest("[data-rp-print]")) {   // 今のステップだけでなく、全文を印刷する
      let pr = document.getElementById("rp-print");
      if (!pr) { pr = document.createElement("article"); pr.id = "rp-print"; pr.className = "prose"; pr.innerHTML = `<h1>${esc(meta.title)}</h1>` + html; document.body.appendChild(pr); }
      window.print();
    }
  });
  const s = document.createElement("script"); s.src = ROOT + "learn/engine.js"; document.body.appendChild(s);
}).catch(e => {
  const next = encodeURIComponent("reports/read/?id=" + id);
  if (e && e.login) say(`<p>レポートを読むには、<a href="${ROOT}login/?next=${next}">ログイン</a>してください。</p>`);
  else if (sample) say("<p>要約版を読み込めませんでした。時間をおいて、もう一度お試しください。</p>");
  else say(`<p>このレポートは、会員プラン（月額1,480円・税込。全講座見放題）の方が読めます。</p><p><a class="btn warm" href="${ROOT}my/plan/">会員プランを見る</a>　<a href="${ROOT}reports/read/?id=${esc(id)}&amp;sample=1">無料の要約版を読む</a></p>${meta.free ? `<p>${esc(meta.free)}は、<a href="${ROOT}reports/request/?id=${esc(id)}">会社名を入れて全文を無料で受け取れます</a>。</p>` : ""}`);
});
})();
