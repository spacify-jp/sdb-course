// 講座サイトの表示エンジン。
// course.js（講座の目次）と chapters/chNN.js（章のデータ）を読み、
// #/ で講座トップ、#/ch01 のように章を表示する。サーバ不要の静的サイト。
(function(){
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]));
const S = n => `<span class="src">[${n}]</span>`;
const KEYS = ["A","B","C","D"];
// 表示の言語。日本語以外の学習画面（en/learn/ など）は、course/<言語>/course.js の lang と、ページが読み込む I18N（learn/i18n/<言語>.js）の訳を使う
const LANG = (window.COURSE && COURSE.lang) || "ja";
const INTL = LANG !== "ja";
const tr = (s, v) => { const r = (INTL && window.I18N && I18N[s]) || s; return v ? r.replace(/\{(\w+)\}/g, (m, k) => v[k] !== undefined ? v[k] : m) : r; };
const SEP = INTL ? " | " : "｜";
// どの講座の学習画面か（learn/ は検定対策講座、learn/marketer/ などは独自資格の講座）
const CID = document.body.dataset.course || "sdb";
const SUMMARY_KEY = INTL ? `sdb-${LANG}-summary` : CID === "sdb" ? "sdb-prep-summary-v1" : `sdb-cert-${CID}-summary`;
const UNIT = (window.COURSE && COURSE.unit) || "章";
const PACE = (window.COURSE && COURSE.pace) || {sec: 72, text: "本番は約50問を60分で解くので、1問あたり約72秒です。"};   // 章の数え方（解析エンジニア講座は「回」）
const FULL_TITLE = () => COURSE.subtitle ? (INTL ? `${COURSE.title} (${COURSE.subtitle})` : `${COURSE.title}（${COURSE.subtitle}）`) : COURSE.title;
const chName = no => INTL ? `${UNIT} ${no}` : `第${no}${UNIT}`;
// 章が1つだけの講座（宇宙業界の仕事入門。course.js の single: true）は、「第1章」を付けずに章の題名だけを出す
const chLabel = c => COURSE.single ? c.title : `${chName(c.no)} ${c.title}`;
const chapters = {};      // 読み込み済みの章
// ページの側で先に用意した章（買ったあとのレポートを読む画面 reports/read/ は、本文を見出しで区切って1章にする。assets/report-read.js）
(window.SDB_PRELOAD || []).forEach(c => { chapters[c.id] = c; });
const mocks = {};         // 読み込み済みの模擬試験
let ch = null, st = null, timer = null;

// 学習の記録の読み書きは、すべて S2D.store（assets/store.js）を通す。あとでログインと保存の外部サービスに差し替えるため
const load = (k, d) => S2D.store.get(k, d);
const store = (k, v) => S2D.store.set(k, v);
// サイトの中の位置（学習画面は learn/ にある）
const ROOT = document.body.dataset.root || "../";
// 日本語以外の学習画面は、講座トップを学習画面の中（#）に出し、言語のトップ（LROOT）に説明・ご意見・プライバシーを置く
const LROOT = ROOT + LANG + "/";
const HOME = INTL ? "#" : ROOT + ((window.COURSE && COURSE.home) || (CID === "sdb" ? "my/" : `my/${CID}/`));
const COURSE_BASE = ROOT + (document.body.dataset.base || "course/");
const save = () => { store(ch.storageKey, st); saveSummary(); };
function saveSummary(){
  const sum = load(SUMMARY_KEY, {});
  const n = ch.steps.length, d = ch.steps.filter(s => st.done[s.id]).length;
  sum[ch.id] = {pct: Math.round(d / n * 100), last: st.test && st.test.last, total: (ch.test || []).length};
  store(SUMMARY_KEY, sum);
}

window.SDB = { $, esc, S, KEYS, load, store, ROOT, HOME, chName, shareLine: m => shareLine(m), fbLine: w => fbLine(w), registerChapter: c => { chapters[c.id] = c; }, registerMock: m => { mocks[m.id] = m; }, complete: id => complete(id), rerender: () => route() };
const F = () => window.FOCUS;
let justQ = null, justTf = null, justT = null, justFinished = false;
const LAST_KEY = INTL ? `sdb-${LANG}-last` : CID === "sdb" ? "sdb-focus-last" : `sdb-cert-${CID}-last`;

// ---- 章ファイルの読み込み（script タグなので file:// でも動く） ----
// 会員だけが読める原稿（第3〜11章・模擬試験）は、サイトに置かず、ログインした会員にだけ Supabase から渡す
function lockedErr(){ const e = new Error("locked"); e.locked = true; return e; }
function loadPaid(name, done){
  const A = window.S2D && S2D.auth;
  if (!A) return Promise.reject(lockedErr());
  // 原稿の名前は、検定対策講座は ch03 など、独自資格の講座は marketer-ch01 など（Supabase の course_files 表の name）
  // 分野の講座（course.js の allAccess: true）は、会員プランの全講座見放題で読める（A.member＝検定対策講座の判定と同じ）
  const isMember = () => CID === "sdb" || COURSE.allAccess ? A.member : A.isMemberOf(CID);
  return A.ready.then(() => { if (!isMember()) throw lockedErr(); return A.loadPaid(CID === "sdb" ? name : `${CID}-${name}`); })
    .then(body => { (new Function(body))(); const r = done(); if (!r) throw new Error("not registered"); return r; });
}
function loadChapter(id){
  if (chapters[id]) return Promise.resolve(chapters[id]);
  const meta = COURSE.chapters.find(c => c.id === id);
  if (!meta || !meta.file) return Promise.reject(new Error("not found"));
  if (meta.paid) return loadPaid(id, () => chapters[id]);
  return new Promise((ok, ng) => {
    const s = document.createElement("script");
    s.src = COURSE_BASE + meta.file; s.onload = () => chapters[id] ? ok(chapters[id]) : ng(new Error("not registered")); s.onerror = ng;
    document.head.appendChild(s);
  });
}

// ---- ルーティング ----
function route(){
  clearInterval(timer);
  if (mx && document.getElementById("mx-time")) { mockSave(); mx = null; }   // 解きかけの模擬試験を離れるときは、続きを残す
  closeNav(); $("#tocbtn").hidden = true;
  const hm = location.hash.match(/^#(ch\d+)(?:\/([\w-]+))?$/) || [];
  const id = hm[1], want = hm[2];
  if (LS.au && !LS.au.paused && !(id && LS.chObj && LS.chObj.id === id)) LS.au.pause();   // 章の画面を離れたら、音声を止める
  const pg = (location.hash.match(/^#(about|privacy|external)$/) || [])[1];
  if (pg) { location.replace(INTL ? LROOT + "#" + pg : ROOT + (pg === "external" ? "privacy/#external" : pg + "/")); return; }
  if (/^#glossary/.test(location.hash)) return renderGlossary();
  if (location.hash === "#quiz") return renderQuiz();
  // ほかのファイルが足す画面（learn/drill.js の弱点診断・暗記カード）。[正規表現, 表示する関数] の並び
  const extra = (window.SDB_ROUTES || []).find(([re]) => re.test(location.hash));
  if (extra && !INTL && CID === "sdb") { document.body.dataset.view = "home"; $("#prog").hidden = true; $("#nav").innerHTML = ""; return extra[1](location.hash); }
  if (/^#buy\//.test(location.hash) && window.SDB_HOOKS && SDB_HOOKS.buy) return SDB_HOOKS.buy(decodeURIComponent(location.hash.slice(5)));
  const mk = location.hash.match(/^#exam(?:\/(\d+))?$/);
  if (mk) return renderMock(mk[1] ? +mk[1] : 0);
  if (!id) { if (INTL || COURSE.learnHome) return renderHome(); location.replace(HOME); return; }   // learnHome：分野の講座は、学習画面の中に講座のホーム（続きから・章ごとの進み具合）を出す
  loadChapter(id).then(c => {
    ch = c;
    st = Object.assign({cur:0, done:{}, ans:{}, tf:{}, test:null, wrong:[]}, load(c.storageKey, {}));
    if (want) { const j = want === "test" ? c.steps.findIndex(s => s.kind === "test") : c.steps.findIndex(s => s.id === want);
      if (j >= 0) { st.cur = j; if (want === "test" && st.test && st.test.phase !== "q") st.test.phase = "intro"; }
      history.replaceState(null, "", "#" + c.id); }
    document.title = `${chLabel(c)}${SEP}${FULL_TITLE()}`;
    remember();
    render(); window.scrollTo(0, 0);
  }).catch(e => { if (e && e.locked) renderLocked(COURSE.chapters.find(c => c.id === id)); else if (INTL) renderHome(); else location.hash = ""; });
}

// 無料の「宇宙業界の仕事入門」（learn/career/・career/）から会員の章へ来た人には、戻る道を出す
function fromCareer(){
  try {
    const u = new URL(document.referrer);
    return LANG === "ja" && CID === "sdb" && u.origin === location.origin && /\/(learn\/)?career\//.test(u.pathname);
  } catch(e) { return false; }
}

// ---- 会員でない人が、会員の章や模擬試験を開いたとき ----
function renderLocked(meta, mock){
  const A = window.S2D && S2D.auth, inUser = A && A.user;
  const title = mock ? "模擬試験" : `${chName(meta.no)} ${meta.title}`;
  document.title = `${title}${SEP}${FULL_TITLE()}`;
  mockFrame(title);
  const back = encodeURIComponent("learn/" + location.hash);
  const list = mock ? `<p>本番の形式（4択・50問・60分）に合わせて6科目から作った予想問題の模擬試験が2回あります。終わると、科目ごとの正答率と、見直すとよい章が出ます。</p>`
    : `<p>この章で学ぶこと</p><ol class="lock-list">${(meta.sections || []).map(x => `<li>${esc(x)}</li>`).join("")}</ol>`;
  $("#view").innerHTML = `<div class="eyebrow">${mock ? "MOCK EXAM" : "CHAPTER " + meta.no}</div><h1>${esc(mock ? "模擬試験" : meta.title)}</h1>
    <div class="lock-box"><p class="lock-title"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>${mock ? "模擬試験" : "この章"}は、会員プランで${mock ? "受けられ" : "読め"}ます</p>
      <p>${COURSE.lockText || "第3〜11章と模擬試験は、会員プラン（月額1,480円・税込。全講座・業界別レポート・PDF版・サットAIも見放題）の方が使えます。第1〜2章と10問力試しは、無料で使えます。"}</p>
      ${inUser ? "" : `<p class="lock-note">すでに会員の方は、ログインすると続きから読めます。</p>`}
      <div class="actions">${inUser ? "" : `<a class="btn warm" href="${ROOT}login/?next=${back}">ログインする</a>`}<a class="btn ${inUser ? "warm" : "ghost"}" href="${ROOT}my/plan/">会員プランを見る</a></div></div>
    <div class="prose">${list}</div>
    <div class="actions">${fromCareer() ? `<a class="btn ghost" href="${esc(document.referrer)}">← 前のページに戻る</a>` : ""}${CID === "sdb" ? `<a class="btn ghost" href="#ch01">無料の第1章を読む</a>` : COURSE.freeLink ? `<a class="btn ghost" href="${ROOT}${COURSE.freeLink[0]}">${esc(COURSE.freeLink[1])}</a>` : ""}<a class="btn ghost" href="${HOME}">${tr("← 講座トップへ")}</a></div>`;
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);

// ---- 講座トップ ----
function card(c){
  const s = load(SUMMARY_KEY, {})[c.id] || {}, open = !!c.file || !!(c.mocks && c.mocks.length);
  return `<li class="chcard ${open ? "" : "soon"} ${c.kind === "exam" ? "exam" : ""}">
    <div class="chno">${c.kind === "exam" ? tr("模擬試験") : chName(c.no)}</div>
    <div class="chbody"><h3>${esc(c.title)}${COURSE.learnHome && c.paid ? ` <span class="chip">会員</span>` : ""}</h3>
     ${open ? `<div class="chprog"><div class="track"><div class="fill" style="width:${s.pct || 0}%"></div></div><span class="pct">${s.pct || 0}%</span></div>
       ${s.last !== undefined && s.last !== null ? `<div class="chskill">${tr("章末テスト 前回 {a} / {b} 問", {a: s.last, b: s.total})}</div>` : ""}` : `<div class="chskill">${tr("準備中")}${INTL ? ` · <a href="${LROOT}#waitlist">${tr("できたら知らせてもらう")}</a>` : ""}</div>`}
     <details class="chtoc"><summary>${tr("この章で学ぶこと")}</summary>
      <ol>${c.sections.map(x => `<li>${esc(x)}</li>`).join("")}</ol>
      ${c.keywords.length ? `<div class="chips">${c.keywords.map(k => `<span class="chip">${esc(k)}</span>`).join("")}</div>` : ""}
     </details>
    </div>
    ${open ? `<a class="btn ${s.pct ? "" : "warm"}" href="#${c.id}">${COURSE.learnHome && c.paid && !s.pct ? "読む（会員）" : tr(s.pct ? (s.pct === 100 ? "復習する" : "続きから") : "始める")}</a>` : ""}
  </li>`;
}
function renderHome(){
  document.title = FULL_TITLE();
  document.body.dataset.view = "home";
  $("#crumb").innerHTML = `<b>${esc(COURSE.title)}</b>`;
  $("#prog").hidden = true;
  const sum = load(SUMMARY_KEY, {});
  const ready = COURSE.chapters.filter(c => c.file);
  const avg = ready.length ? Math.round(ready.reduce((a, c) => a + ((sum[c.id] || {}).pct || 0), 0) / COURSE.chapters.length) : 0;
  $("#nav").innerHTML = "";
  $("#view").innerHTML = `${F() ? F().panel(resumeHTML(sum)) : ""}<div class="notice">${COURSE.disclaimer}</div>
   <div class="eyebrow">COURSE</div><h1>${esc(COURSE.title)}</h1>${COURSE.subtitle ? `<p class="subtitle">${esc(COURSE.subtitle)}</p>` : ""}
   <div class="prose"><p class="lead">${esc(COURSE.lead)}</p></div>
   ${window.QUIZ ? `<div class="starter"><div><b>${tr("まず10問で、今の力を確かめる")}</b><span>${tr("6科目から1問ずつ以上。結果から、どの章から始めるとよいかを案内します（約5分・無料）")}</span></div><a class="btn warm" href="#quiz">${tr("10問力試し")}</a><a class="btn ghost" href="#glossary">${tr("用語集（{n}語）", {n: (window.GLOSSARY || []).length})}</a></div>` : ""}
   ${COURSE.metaLine ? `<div class="meta">${COURSE.metaLine.map(x => `<span>${esc(x)}</span>`).join("")}<span>${tr("講座全体の進み具合 {n}%", {n: avg})}</span></div>` : `<div class="meta"><span>${tr("全{n}章＋模擬試験", {n: COURSE.chapters.filter(c => c.kind !== "exam").length})}</span><span>${tr("シラバス6科目を網羅")}</span><span>${tr("公開中 {n}章", {n: ready.length})}</span><span>${tr("講座全体の進み具合 {n}%", {n: avg})}</span></div>`}
   ${COURSE.subjects.map(sj => `<section class="subj"><div class="subj-head"><span class="subj-no">${tr("科目{n}", {n: sj.no})}</span><div><h2>${esc(sj.title)}</h2><p>${tr("目標　")}${esc(sj.goal)}</p></div></div>
     <ol class="chlist">${COURSE.chapters.filter(c => c.subject === sj.no).map(card).join("")}</ol></section>`).join("")}
   <section class="subj"><ol class="chlist">${COURSE.chapters.filter(c => !c.subject).map(card).join("")}</ol></section>
   <p class="note">${INTL ? tr("学習の記録は、このブラウザの中だけに保存され、運営者には送られません。<a href=\"#privacy\">プライバシーポリシー</a>") : "学習の記録は、このブラウザの中に保存されます。ログインしている方は、ほかの端末でも続きから学べるよう、アカウントにも保存します。<a href=\"#privacy\">プライバシーポリシー</a>"}</p>`;
  if (F()) F().bindPanel();
}
// 続きから（最後に開いたステップ）。迷わず再開できるように、講座トップのいちばん上に置く
function resumeHTML(sum){
  const last = load(LAST_KEY, null), c = last && COURSE.chapters.find(x => x.id === last.id && x.file);
  if (c) { const s = sum[c.id] || {};
    return `<span class="rlabel">${tr("続きから")}</span><b class="rtitle">${chName(c.no)} ${esc(c.title)}</b>
      <span class="rstep">${last.title ? `${tr("ステップ {n}　", {n: last.cur + 1})}${esc(last.title)}` : ""}</span>
      <div class="chprog"><div class="track"><div class="fill" style="width:${s.pct || 0}%"></div></div><span class="pct">${s.pct || 0}%</span></div>
      <a class="btn big" href="#${c.id}">${tr(s.pct === 100 ? "復習する" : "続きを学ぶ")}</a>`; }
  const first = COURSE.chapters.find(x => x.file);
  return `<span class="rlabel">${tr("はじめの一歩")}</span><b class="rtitle">${window.QUIZ ? tr("10問で今の力を確かめる") : `${chName(first.no)} ${esc(first.title)}`}</b>
    <span class="rstep">${window.QUIZ ? tr("約5分。結果から、どの章から始めるとよいかを案内します。") : ""}</span>
    <a class="btn big" href="${window.QUIZ ? "#quiz" : "#" + first.id}">${tr(window.QUIZ ? "10問力試しを始める" : "始める")}</a>`;
}
function remember(){ if (ch && st) store(LAST_KEY, {id:ch.id, cur:st.cur, title:(ch.steps[st.cur] || {}).title || ""}); }
function openNav(){ document.body.classList.add("navopen"); $("#scrim").hidden = false; $("#tocbtn").setAttribute("aria-expanded", "true"); const c = $("#nav [aria-current]"); if (c) c.focus(); }
function closeNav(){ document.body.classList.remove("navopen"); const sc = $("#scrim"); if (sc) sc.hidden = true; const b = $("#tocbtn"); if (b) b.setAttribute("aria-expanded", "false"); }
function renderPage(name){
  const pg = (window.PAGES || {})[name];
  if (!pg) { location.hash = ""; return; }
  document.title = `${pg.title}${SEP}${FULL_TITLE()}`;
  document.body.dataset.view = "home";
  $("#crumb").innerHTML = `<a href="${HOME}">${esc(COURSE.title)}</a><b>${esc(pg.title)}</b>`;
  $("#prog").hidden = true; $("#nav").innerHTML = "";
  $("#view").innerHTML = `<div class="eyebrow">ABOUT</div><h1>${esc(pg.title)}</h1><div class="prose legal">${pg.html(COURSE.site || {})}</div>
    <div class="actions"><a class="btn ghost" href="${HOME}">${tr("← 講座トップへ")}</a></div>`;
  const clr = $("#clear-data");
  if (clr) clr.onclick = () => {
    S2D.store.clear("sdb-");
    $("#clear-msg").textContent = "このブラウザに保存された学習記録を消しました。";
  };
  window.scrollTo(0, 0);
}
function renderGlossary(){   // 科目の無い講座（分野の講座。2026-12-15）は、言葉を章ごとに並べる
  const G = window.GLOSSARY || [];
  document.title = `${tr("用語集")}${SEP}${FULL_TITLE()}`;
  document.body.dataset.view = "home";
  $("#crumb").innerHTML = `<a href="${HOME}">${esc(COURSE.title)}</a><b>${tr("用語集")}</b>`;
  $("#prog").hidden = true; $("#nav").innerHTML = "";
  const chOf = id => COURSE.chapters.find(c => c.id === id) || {};
  const item = g => { const c = chOf(g.ch); return `<li class="gl" id="g-${encodeURIComponent(g.term)}" data-t="${esc(g.term + " " + g.summary)}"><b>${esc(g.term)}</b><p>${esc(g.summary)}</p>
    <span class="gl-ch">${c.file ? `<a href="#${c.id}">${tr("{ch} で学ぶ →", {ch: chName(c.no) + " " + esc(c.title)})}</a>` : `${chName(c.no)} ${esc(c.title)}${tr("（準備中）")}`}</span></li>`; };
  $("#view").innerHTML = `<div class="eyebrow">GLOSSARY</div><h1>${tr("用語集")}</h1>
    <div class="prose"><p class="lead">${COURSE.subjects.length ? tr("シラバスのキーワード{n}語を、一言で説明します。くわしくは各章で学べます。", {n: G.length}) : `この講座の言葉${G.length}語を、一言で説明します。くわしくは各章で学べます。`}</p></div>
    <input class="gl-search" id="glq" type="search" placeholder="${tr("用語をさがす（SAR、軌道、補正など）")}" aria-label="${tr("用語をさがす")}">
    ${COURSE.subjects.length ? "" : COURSE.chapters.map(c => { const list = G.filter(g => g.ch === c.id); return list.length ? `<section class="gl-sec"><h2>${chName(c.no)} ${esc(c.title)}</h2><ul class="gl-list">${list.map(item).join("")}</ul></section>` : ""; }).join("")}
    ${COURSE.subjects.map(sj => { const list = G.filter(g => chOf(g.ch).subject === sj.no); return list.length ? `<section class="gl-sec"><h2><span class="subj-no">${tr("科目{n}", {n: sj.no})}</span> ${esc(sj.title)}</h2><ul class="gl-list">${list.map(item).join("")}</ul></section>` : ""; }).join("")}
    <p class="note" id="gl-none" hidden>${tr("見つかりませんでした。")}</p>
    <div class="actions"><a class="btn ghost" href="${HOME}">${tr("← 講座トップへ")}</a>${(window.QUIZ || []).length ? `<a class="btn warm" href="#quiz">${tr("10問力試し")}</a>` : ""}${!INTL && CID === "sdb" && window.SDB_ROUTES ? `<a class="btn ghost" href="#cards">暗記カードで覚える</a>` : ""}</div>`;
  $("#glq").oninput = e => { const q = e.target.value.trim().toLowerCase(); let n = 0;
    document.querySelectorAll(".gl").forEach(li => { const hit = !q || li.dataset.t.toLowerCase().includes(q); li.hidden = !hit; if (hit) n++; });
    document.querySelectorAll(".gl-sec").forEach(sec => sec.hidden = !sec.querySelector(".gl:not([hidden])"));
    $("#gl-none").hidden = n > 0; };
  const m = location.hash.match(/^#glossary\/(.+)$/);
  if (m) { const el = document.getElementById("g-" + m[1]); if (el) { el.classList.add("hl"); el.scrollIntoView({block:"center"}); return; } }
  window.scrollTo(0, 0);
}
const QUIZ_KEY = INTL ? `sdb-${LANG}-quiz` : "sdb-quiz-v1";
let qz = null;
function renderQuiz(){
  const Q = window.QUIZ || [];
  if (!Q.length) { location.hash = ""; return; }
  document.title = `${tr("10問力試し")}${SEP}${FULL_TITLE()}`;
  document.body.dataset.view = "home";
  $("#crumb").innerHTML = `<a href="${HOME}">${esc(COURSE.title)}</a><b>${tr("10問力試し")}</b>`;
  $("#prog").hidden = true; $("#nav").innerHTML = "";
  qz = {at:0, picks:{}};
  const last = load(QUIZ_KEY, null);
  $("#view").innerHTML = `<div class="eyebrow">CHECK</div><h1>${tr("10問力試し")}</h1>
    <div class="prose"><p class="lead">${tr("シラバスの6科目から{n}問。答えると、科目ごとの結果と、どの章から始めるとよいかが出ます。目安は約5分です。", {n: Q.length})}</p>
    <p>${tr("結果はこのブラウザの中に保存されます。問題の改善のため、どの選択肢を選んだかだけを名前なしで集計に使います。")}</p></div>
    ${last ? `<p class="note">${tr("前回の結果　{n} / {t} 問（{d}）", {n: last.n, t: last.total, d: esc(last.at.slice(0,10))})}</p>` : ""}
    <div class="actions"><button class="btn warm" id="qz-go">${tr(last ? "もう一度解く" : "始める")}</button><a class="btn ghost" href="${HOME}">${tr("← 講座トップへ")}</a></div>`;
  $("#qz-go").onclick = quizQ;
  window.scrollTo(0, 0);
}
function quizQ(){
  const Q = window.QUIZ, q = Q[qz.at];
  const sj = COURSE.subjects.find(s => s.no === q.subject) || {};
  $("#view").innerHTML = `<div class="eyebrow">QUESTION ${qz.at + 1} / ${Q.length}</div>
    <div class="q"><div class="q-head">${tr("科目{n}", {n: q.subject})}　${esc(sj.title || "")}</div><p class="q-text">${esc(q.q)}</p>
    <div class="choices">${q.choices.map((c, k) => `<button class="ch" data-k="${k}"><span class="k">${KEYS[k]}</span><span>${esc(c.t)}</span></button>`).join("")}</div></div>`;
  document.querySelectorAll("#view .ch").forEach(b => b.onclick = () => {
    qz.picks[qz.at] = +b.dataset.k; qz.at++;
    if (qz.at < Q.length) { quizQ(); window.scrollTo({top:0, behavior:"smooth"}); } else quizResult();
  });
}
function quizResult(){
  const Q = window.QUIZ;
  const rows = Q.map((q, i) => ({q, a:qz.picks[i], ok:!!(q.choices[qz.picks[i]] || {}).ok}));
  const n = rows.filter(r => r.ok).length;
  const retry = !!load(QUIZ_KEY, null);
  const bySj = COURSE.subjects.map(sj => { const r = rows.filter(x => x.q.subject === sj.no); return {sj, n:r.filter(x => x.ok).length, t:r.length}; }).filter(x => x.t);
  const weak = rows.filter(r => !r.ok).map(r => r.q.ch);
  const firstWeak = weak.map(id => COURSE.chapters.find(c => c.id === id)).find(c => c);
  // rec＝結果ですすめた章。学習ページ（assets/my.js の pageTop）が、10問を終えて登録した人に「まず10問で」を出し直さず、この章を出す（成長の打ち手 2026-12-16）
  store(QUIZ_KEY, {n, total:Q.length, at:new Date().toISOString(), rec:firstWeak ? firstWeak.id : null});
  logAnswers("quiz", "quiz", Q, i => qz.picks[i], retry);
  const free = null;
  // 会員の章をすすめるとき、会員でない人（body に is-member が無い人）には、会員の章だと分かる印と、無料で続ける道を出す（app.css の .qz-free）
  const SDBJA = !INTL && CID === "sdb";
  const paidMark = c => SDBJA && c.paid ? `<span class="qz-paid">（会員）</span>` : "";
  const freeChs = SDBJA ? COURSE.chapters.filter(c => c.file && !c.paid && c.kind !== "exam") : [];
  const rec = firstWeak ? `<p>${tr("まずは<b>{ch}「{t}」</b>から始めるのがおすすめです。", {ch: chName(firstWeak.no), t: esc(firstWeak.title)})}${paidMark(firstWeak)}${firstWeak.file ? "" : tr("（この章は準備中です）")}</p>` : `<p>${tr("全問正解です。章末テストで、細かいところまで確かめましょう。")}</p>`;
  const paidChs = COURSE.chapters.filter(c => c.paid && c.kind !== "exam");
  const paidRange = paidChs.length ? `第${paidChs[0].no}〜${paidChs[paidChs.length - 1].no}章` : "";
  const freeBox = SDBJA && firstWeak && firstWeak.paid && freeChs.length ? `<div class="qz-free"><b>${chName(firstWeak.no)}は会員の章です</b>
      <span>会員でなくても、無料の${freeChs.map(c => chName(c.no)).join("と")}、用語集（${(window.GLOSSARY || []).length}語）、弱点診断（詳細版）は、登録なしで使えます。${paidRange}と模擬試験は、会員プラン（月額1,480円・税込）で使えます。</span>
      <span class="actions"><a class="btn warm" href="#${freeChs[0].id}">無料の${chName(freeChs[0].no)}を読む</a><a class="btn ghost" href="#glossary">用語集で言葉を確かめる</a><a class="btn ghost" href="${ROOT}my/plan/?from=quiz-result">会員プランを見る</a></span></div>` : "";
  // 無料の登録で増えること（ログインしている人には出さない。app.css の .is-user .qz-join）。10問力試し → 無料の登録 → 会員の2段目の入口（成長の打ち手 2026-12-16）
  const joinBox = SDBJA ? `<div class="qz-join"><b>無料の登録で、できること</b>
      <span>メールアドレスだけで登録できます（パスワードは使いません。お金はかかりません）。登録すると、この結果と学習の記録を、ほかの端末でも続けられます。暗記カードは、登録なしで使える科目1・2の束に加えて、科目3〜6の束と、忘れかけた言葉だけを出す「今日の復習」も使えます。AI に聞くで、3回まで質問できます。</span>
      <a class="btn ghost" href="${ROOT}login/?from=quiz-result">無料で登録する</a></div>` : "";
  $("#view").innerHTML = `<div class="eyebrow">RESULT</div><h1>${tr("{n} / {t} 問 正解", {n, t: Q.length})}</h1>
    ${redoBtn("qz-again2", tr("答えを消して、解き直す"))}
    <div class="prose">${rec}${freeBox}${free ? `<p>無料で全文を読める<a href="#${free.id}">${chName(free.no)}「${esc(free.title)}」</a>で、講座の進め方を試せます。</p>` : ""}</div>
    <table class="qz-tbl"><thead><tr><th>${tr("科目")}</th><th>${tr("正解")}</th></tr></thead><tbody>${bySj.map(x => `<tr><td>${tr("科目{n}", {n: x.sj.no})}　${esc(x.sj.title)}</td><td>${x.n} / ${x.t}</td></tr>`).join("")}</tbody></table>
    <ol class="rev">${rows.map(r => { const c = COURSE.chapters.find(x => x.id === r.q.ch) || {}; const ci = r.q.choices.findIndex(x => x.ok); return `<li><span class="mk ${r.ok ? "ok" : "ng"}">${r.ok ? "○" : "✕"}</span>${esc(r.q.q)}
      <details ${r.ok ? "" : "open"}><summary>${tr("解説")}</summary>
      <p>${tr("あなたの答え　")}${KEYS[r.a]}　${esc(r.q.choices[r.a].t)}<br>${esc(r.q.choices[r.a].why)}</p>
      ${r.ok ? "" : `<p>${tr("正解　")}${KEYS[ci]}　${esc(r.q.choices[ci].t)}<br>${esc(r.q.choices[ci].why)}</p>`}
      <p>${c.file ? `<a href="#${c.id}">${tr("{ch}で学ぶ →", {ch: chName(c.no)})}</a>${paidMark(c)}` : tr("{ch}「{t}」で扱います（準備中）", {ch: chName(c.no), t: esc(c.title || "")})}</p></details></li>`; }).join("")}</ol>
    ${!INTL && CID === "sdb" && window.SDB_ROUTES ? `<div class="dg-next"><b>章ごとの弱点まで知りたいときは</b><span>弱点診断（詳細版）は、11章それぞれから出題して、弱い章と、次に読む章・ステップを順番に出します（約30問・10分・無料）。</span><a class="btn warm" href="#diag">弱点診断（詳細版）へ</a></div>` : ""}
    ${joinBox}
    <div class="actions"><button class="btn ghost" id="qz-again">${tr("もう一度解く")}</button><a class="btn" href="${HOME}">${tr("講座トップへ")}</a></div>`;
  $("#view").insertAdjacentHTML("beforeend", (INTL ? "" : shareLine(`サテライトデータビジネス検定の10問力試し、${n}/${Q.length}問正解でした。無料で試せます`)) + fbLine("10問力試しの結果"));
  $("#qz-again").onclick = $("#qz-again2").onclick = () => { qz = {at:0, picks:{}}; quizQ(); window.scrollTo(0, 0); };
  window.scrollTo(0, 0);
}


// ---- 模擬試験（#exam で回の一覧、#exam/1 で第1回） ----
const MOCK_KEY = "sdb-mock-v1";
// 解きかけの模擬試験（2026-12-16）。ページを離れても、答えと残り時間を残して続きから解ける（1日15分のすき間で進める人のため）。
// 時間はページを開いているあいだだけ進み、離れているあいだは止まる
const MOCK_RUN_KEY = "sdb-mock-run-v1";
let mx = null;
function mockSave(){
  if (!mx) return;
  const runs = load(MOCK_RUN_KEY, {});
  runs["mock" + mx.n] = {at:mx.at, picks:mx.picks, flag:mx.flag, left:mockLeft(), saved:new Date().toISOString()};
  store(MOCK_RUN_KEY, runs);
}
function mockRun(n){ return load(MOCK_RUN_KEY, {})["mock" + n] || null; }
function mockDrop(n){ const runs = load(MOCK_RUN_KEY, {}); delete runs["mock" + n]; store(MOCK_RUN_KEY, runs); }
function mockStart(m, n, run){
  mx = {m, n, at:run ? run.at : 0, picks:run ? run.picks : {}, flag:run ? run.flag || {} : {}, left:run ? run.left : m.minutes * 60, t0:Date.now(), sure:false};
  clearInterval(timer); timer = setInterval(mockTick, 1000); mockSave(); mockQ();
}
// 別のアプリに切り替えたり画面を閉じたりしたら、その時点で残し、時間を止める。戻ったら、そこから進める
document.addEventListener("visibilitychange", () => {
  if (!mx || !document.getElementById("mx-time")) return;
  if (document.hidden) { mx.left = mockLeft(); mx.t0 = Date.now(); mx.paused = true; mockSave(); }
  else if (mx.paused) { mx.paused = false; mx.t0 = Date.now(); }
});
window.addEventListener("pagehide", () => { if (mx && document.getElementById("mx-time")) mockSave(); });
function examMeta(){ return COURSE.chapters.find(c => c.kind === "exam") || {}; }
function loadMock(n){
  const id = "mock" + n, f = (examMeta().mocks || [])[n - 1];
  if (mocks[id]) return Promise.resolve(mocks[id]);
  if (!f) return Promise.reject(new Error("not found"));
  if (examMeta().paid) return loadPaid(id, () => mocks[id]);
  return new Promise((ok, ng) => { const s = document.createElement("script"); s.src = COURSE_BASE + f; s.onload = () => mocks[id] ? ok(mocks[id]) : ng(new Error("not registered")); s.onerror = ng; document.head.appendChild(s); });
}
function mockFrame(title){
  document.body.dataset.view = "home";
  $("#crumb").innerHTML = `<a href="${HOME}">${esc(COURSE.title)}</a><b>${esc(title)}</b>`;
  $("#prog").hidden = true; $("#nav").innerHTML = "";
}
function renderMock(n){
  const em = examMeta(), list = em.mocks || [];
  if (!list.length) { location.hash = ""; return; }
  if (!n) {
    document.title = `模擬試験${SEP}${FULL_TITLE()}`; mockFrame("模擬試験");
    const rec = load(MOCK_KEY, {});
    $("#view").innerHTML = `<div class="eyebrow">MOCK EXAM</div><h1>${esc(em.title)}</h1>
      <div class="prose"><p class="lead">本番の形式に合わせて作った予想問題です。4択で、6科目から50問を60分で解きます。終わると、科目ごとの正答率と、見直すとよい章が出ます。</p>
      <p>途中でやめても、答えと残り時間が残り、次に開くと続きから解けます（ページを離れているあいだは時間が止まります）。本番の練習には、60分を通して解くのがおすすめです。</p>
      <p>1回目で弱いところを見つけて章を復習し、2回目で仕上がりを確かめる使い方を想定しています。結果はこのブラウザの中に保存されます（問題の改善のため、選んだ選択肢だけを名前なしで集計に使います）。</p></div>
      <ol class="rev">${list.map((f, i) => { const r = rec["mock" + (i + 1)], run0 = mockRun(i + 1), run = run0 && run0.left > 0 ? run0 : null; return `<li><b>第${i + 1}回</b>　${run ? `解きかけ（答えた問題 ${Object.keys(run.picks || {}).length}問・残り ${Math.ceil(run.left / 60)}分）` : r ? `前回 ${r.n} / ${r.total} 問（${esc(r.at.slice(0, 10))}）` : "未受験"}
        <div class="actions"><a class="btn ${r && !run ? "ghost" : "warm"}" href="#exam/${i + 1}">${run ? "続きから解く" : r ? "もう一度解く" : "始める"}</a></div></li>`; }).join("")}</ol>
      <div class="actions"><a class="btn ghost" href="${HOME}">${tr("← 講座トップへ")}</a></div>`;
    window.scrollTo(0, 0); return;
  }
  loadMock(n).then(m => {
    document.title = `${m.title}${SEP}${FULL_TITLE()}`; mockFrame(m.title);
    const run = mockRun(n), ok = run && run.left > 0 && run.picks;
    $("#view").innerHTML = `<div class="eyebrow">MOCK EXAM ${n}</div><h1>${esc(m.title)}</h1>
      <div class="prose"><p class="lead">${m.questions.length}問・${m.minutes}分。時間になると自動で採点します。</p>
      <p>問題は前後に行き来でき、迷った問題には印をつけておけます。途中でページを離れても、答えと残り時間が残り、次に開くと続きから解けます。ページを離れているあいだは、時間が止まります。</p>
      ${ok ? `<p><b>解きかけの回があります。</b>答えた問題 ${Object.keys(run.picks).length} / ${m.questions.length}問、残り ${Math.floor(run.left / 60)}分${String(run.left % 60).padStart(2, "0")}秒。</p>` : ""}</div>
      <div class="actions">${ok ? `<button class="btn warm" id="mx-cont">続きから解く</button><button class="btn ghost" id="mx-go">最初から解き直す</button>` : `<button class="btn warm" id="mx-go">始める（${m.minutes}分）</button>`}<a class="btn ghost" href="#exam">← 模擬試験の一覧へ</a></div>`;
    $("#mx-go").onclick = () => { mockDrop(n); mockStart(m, n, null); };
    if ($("#mx-cont")) $("#mx-cont").onclick = () => mockStart(m, n, run);
    window.scrollTo(0, 0);
  }).catch(e => { if (e && e.locked) renderLocked(examMeta(), true); else location.hash = "#exam"; });
}
function mockLeft(){ return mx.paused ? mx.left : Math.max(0, mx.left - Math.floor((Date.now() - mx.t0) / 1000)); }
function mockTick(){
  const t = mockLeft(), el = document.getElementById("mx-time");
  if (el) el.textContent = `残り ${Math.floor(t / 60)}分${String(t % 60).padStart(2, "0")}秒`;
  if (!t) mockGrade();
  else if (t % 15 === 0) mockSave();   // 電池切れなどで閉じても、15秒前までの残り時間が残る
}
function mockQ(){
  const Q = mx.m.questions, q = Q[mx.at], sj = COURSE.subjects.find(s => s.no === q.subject) || {};
  const answered = Object.keys(mx.picks).length;
  $("#view").innerHTML = `<div class="tbar" aria-hidden="true"><i style="width:${Math.round(answered / Q.length * 100)}%"></i></div><div class="eyebrow">QUESTION ${mx.at + 1} / ${Q.length}　<span id="mx-time"></span></div>
    <div class="q"><div class="q-head">${tr("科目{n}", {n: q.subject})}　${esc(sj.title || "")}</div><p class="q-text">${esc(q.q)}</p>
    <div class="choices">${q.choices.map((c, k) => `<button class="ch ${mx.picks[mx.at] === k ? "sel" : ""}" data-k="${k}" aria-pressed="${mx.picks[mx.at] === k}"><span class="k">${KEYS[k]}</span><span>${esc(c.t)}</span></button>`).join("")}</div></div>
    <div class="actions"><button class="btn ghost" id="mx-prev" ${mx.at ? "" : "disabled"}>← 前へ</button>
      <button class="btn ghost" id="mx-flag">${mx.flag[mx.at] ? "印を外す" : "あとで見直す印"}</button>
      <button class="btn" id="mx-next">${mx.at + 1 < Q.length ? "次へ →" : "最初の問題へ"}</button></div>
    <div class="mx-grid" aria-label="問題の一覧">${Q.map((_, i) => `<button class="${i === mx.at ? "cur" : ""} ${mx.picks[i] !== undefined ? "done" : ""} ${mx.flag[i] ? "flag" : ""}" data-i="${i}">${i + 1}</button>`).join("")}</div>
    <p class="note">答えた問題 ${answered} / ${Q.length}</p>
    <div class="actions"><button class="btn warm" id="mx-end">${mx.sure ? `本当に採点する（未回答 ${Q.length - answered} 問）` : "採点する"}</button></div>`;
  mockTick();
  document.querySelectorAll("#view .ch").forEach(b => b.onclick = () => { mx.picks[mx.at] = +b.dataset.k; mx.sure = false; mockSave(); mockQ(); });
  document.querySelectorAll(".mx-grid button").forEach(b => b.onclick = () => { mx.at = +b.dataset.i; mx.sure = false; mockQ(); window.scrollTo(0, 0); });
  $("#mx-prev").onclick = () => { mx.at--; mx.sure = false; mockQ(); window.scrollTo(0, 0); };
  $("#mx-next").onclick = () => { mx.at = (mx.at + 1) % Q.length; mx.sure = false; mockQ(); window.scrollTo(0, 0); };
  $("#mx-flag").onclick = () => { mx.flag[mx.at] = !mx.flag[mx.at]; mockSave(); mockQ(); };
  $("#mx-end").onclick = () => { if (mx.sure) mockGrade(); else { mx.sure = true; mockQ(); } };
}
function mockGrade(){
  clearInterval(timer);
  const Q = mx.m.questions, used = mx.m.minutes * 60 - mockLeft();
  const rows = Q.map((q, i) => ({q, a:mx.picks[i], ok:mx.picks[i] !== undefined && !!q.choices[mx.picks[i]].ok}));
  const n = rows.filter(r => r.ok).length;
  const bySj = COURSE.subjects.map(sj => { const r = rows.filter(x => x.q.subject === sj.no); return {sj, n:r.filter(x => x.ok).length, t:r.length}; }).filter(x => x.t);
  const byCh = {}; rows.forEach(r => { const b = byCh[r.q.ch] = byCh[r.q.ch] || {n:0, t:0}; b.t++; if (r.ok) b.n++; });
  const weak = Object.entries(byCh).map(([id, b]) => ({c:COURSE.chapters.find(x => x.id === id), rate:b.n / b.t, ...b})).filter(x => x.c && x.rate < 0.7).sort((a, b) => a.rate - b.rate);
  const rec = load(MOCK_KEY, {}), prev = rec["mock" + mx.n]; rec["mock" + mx.n] = {n, total:Q.length, at:new Date().toISOString(), sec:used}; store(MOCK_KEY, rec);
  mockDrop(mx.n);
  logAnswers("mock", "mock" + mx.n, Q, i => mx.picks[i], !!prev);
  if (F()) setTimeout(() => { if (prev && n > prev.n) F().milestone(`<b>自己ベスト更新</b>　${prev.n} → ${n}問`); else if (n / Q.length >= 0.7) F().milestone(`<b>正答率70%を超えました</b>`); else F().toast("おつかれさまでした。見直す章から進めましょう", ""); }, 300);
  document.title = `${mx.m.title} 結果${SEP}${FULL_TITLE()}`;
  $("#view").innerHTML = `<div class="eyebrow">RESULT</div><h1>${n} / ${Q.length} 問 正解（${Math.round(n / Q.length * 100)}%）</h1>
    <p class="note">かかった時間 ${Math.floor(used / 60)}分${used % 60}秒</p>
    <table class="qz-tbl"><thead><tr><th>科目</th><th>正解</th><th>正答率</th></tr></thead><tbody>${bySj.map(x => `<tr><td>${tr("科目{n}", {n: x.sj.no})}　${esc(x.sj.title)}</td><td>${x.n} / ${x.t}</td><td>${Math.round(x.n / x.t * 100)}%</td></tr>`).join("")}</tbody></table>
    <div class="prose">${weak.length ? `<p>正答率が7割に届かなかった章です。低い順に見直すと効率よく伸ばせます。</p><ul>${weak.map(w => `<li>${w.c.file ? `<a href="#${w.c.id}">${chName(w.c.no)}「${esc(w.c.title)}」</a>` : `${chName(w.c.no)}「${esc(w.c.title)}」`}　${w.n} / ${w.t} 問</li>`).join("")}</ul>` : `<p>どの章も7割以上できています。間違えた問題の解説だけ確かめておきましょう。</p>`}</div>
    <ol class="rev">${rows.map(r => { const c = COURSE.chapters.find(x => x.id === r.q.ch) || {}; const ci = r.q.choices.findIndex(x => x.ok); return `<li><span class="mk ${r.ok ? "ok" : "ng"}">${r.ok ? "○" : "✕"}</span>${esc(r.q.q)}
      <details ${r.ok ? "" : "open"}><summary>${tr("解説")}</summary>
      ${r.a === undefined ? "<p>未回答</p>" : `<p>${tr("あなたの答え　")}${KEYS[r.a]}　${esc(r.q.choices[r.a].t)}<br>${esc(r.q.choices[r.a].why)}</p>`}
      ${r.ok ? "" : `<p>${tr("正解　")}${KEYS[ci]}　${esc(r.q.choices[ci].t)}<br>${esc(r.q.choices[ci].why)}</p>`}
      <p>${c.file ? `<a href="#${c.id}">${chName(c.no)}で復習する →</a>` : `${chName(c.no || "")}で扱います`}</p></details></li>`; }).join("")}</ol>
    <div class="actions"><a class="btn ghost" href="#exam">模擬試験の一覧へ</a><a class="btn" href="${HOME}">講座トップへ</a></div>`;
  $("#view").insertAdjacentHTML("beforeend", shareLine(`${COURSE.title}の模擬試験を解きました`) + fbLine("模擬試験の結果"));
  window.scrollTo(0, 0);
}

function renderFooter(){
  const f = $("#foot"); if (!f) return;
  if (INTL) {   // 日本語以外の学習画面
    f.innerHTML = `<nav><a href="#">${tr("講座トップ")}</a><a href="#glossary">${tr("用語集")}</a><a href="#quiz">${tr("10問力試し")}</a><a href="${LROOT}">${tr("このサイトについて")}</a><a href="${LROOT}#feedback">${tr("ご意見を送る")}</a><a href="${LROOT}#privacy">${tr("プライバシーポリシー")}</a><a href="${ROOT}" lang="ja">日本語</a></nav>
    <p>${esc((COURSE.site || {}).operator || "")}</p>`;
    return;
  }
  if (COURSE.footer) { f.innerHTML = COURSE.footer; return; }   // ページの側で決めるフッター（レポート）
  if (CID === "career") {   // 宇宙業界の仕事入門（無料）
    f.innerHTML = `<nav><a href="${HOME}">講座のホーム</a><a href="${ROOT}career/intro/">講座の紹介</a><a href="${ROOT}career/">宇宙業界で働きたい方へ</a><a href="${ROOT}learn/#ch01">検定対策講座の無料の第1章</a><a href="${ROOT}my/guide/">操作ガイド</a><a href="${ROOT}feedback/?from=宇宙業界の仕事入門">ご意見を送る</a><a href="${ROOT}terms/">利用規約</a><a href="${ROOT}privacy/">プライバシーポリシー</a><a href="${ROOT}contact/">お問い合わせ</a></nav>
    <p>${esc((COURSE.site || {}).operator || "")}</p>`;
    return;
  }
  if (CID !== "sdb") {   // 独自資格の講座（運営は Spacify合同会社）
    f.innerHTML = `<nav><a href="${HOME}">講座のホーム</a><a href="${ROOT}courses/${CID}/">資格と講座の紹介</a><a href="${ROOT}courses/${CID}/syllabus/">シラバス</a><a href="${ROOT}my/guide/">操作ガイド</a><a href="${ROOT}terms/">利用規約</a><a href="${ROOT}privacy/">プライバシーポリシー</a><a href="${ROOT}legal/">特定商取引法に基づく表示</a><a href="${ROOT}contact/">お問い合わせ</a></nav>
    <p>${esc((COURSE.site || {}).operator || "")}</p>`;
    return;
  }
  f.innerHTML = `<nav><a href="${HOME}">マイページ</a><a href="#glossary">用語集</a><a href="#quiz">10問力試し</a><a href="#diag">弱点診断</a><a href="#cards">暗記カード</a><a href="${ROOT}my/guide/">操作ガイド</a><a href="${ROOT}about/#course">このサイトについて</a><a href="${ROOT}feedback/">ご意見を送る</a><a href="${ROOT}terms/">利用規約</a><a href="${ROOT}privacy/">プライバシーポリシー</a><a href="${ROOT}legal/">特定商取引法に基づく表示</a><a href="${ROOT}contact/">お問い合わせ</a></nav>
    <p>${esc((COURSE.site || {}).operator || "")}</p>`;
}
renderFooter();

// ---- 章の表示（第1章の作りをそのまま一般化） ----
function progress(){
  const n = ch.steps.length, d = ch.steps.filter(s => st.done[s.id]).length;
  const p = Math.round(d / n * 100);
  $("#fill").style.width = p + "%"; $("#pct").textContent = p + "%";
  const left = n - d;
  $("#left").textContent = left === 0 ? tr("この章はすべて終えました") : left === 1 ? tr("残り1ステップ") : tr("あと{n}ステップ", {n: left});
  $("#segs").innerHTML = ch.steps.map((s, i) => `<li class="${st.done[s.id] ? "done" : ""} ${i === st.cur ? "cur" : ""} ${s.kind === "test" ? "test" : ""}"><button type="button" data-i="${i}" aria-label="${s.kind === "test" ? tr("章末テスト") : tr("ステップ{n}", {n: i + 1})}${tr("　")}${esc(s.title)}${st.done[s.id] ? tr("（完了）") : ""}" ${i === st.cur ? 'aria-current="step"' : ""}></button></li>`).join("");
  $("#segs").querySelectorAll("button").forEach(b => b.onclick = () => go(+b.dataset.i));
}
function renderNav(){
  $("#nav").innerHTML = `<a class="nav-i home" href="${HOME}"><span class="dot">←</span><span class="t">${COURSE.homeLabel || tr("講座トップ")}</span></a><div class="navlabel">${tr("ステップ")}</div>` + ch.steps.map((s, i) =>
    `<button class="nav-i ${st.done[s.id] ? "done" : ""} ${s.kind === "test" ? "test" : ""}" data-i="${i}" ${i === st.cur ? 'aria-current="step"' : ""}>
      <span class="dot">${st.done[s.id] ? "✓" : (s.kind === "test" ? "T" : i + 1)}</span><span class="t">${esc(s.title)}</span></button>`).join("");
  $("#nav").querySelectorAll("button.nav-i").forEach(b => b.onclick = () => go(+b.dataset.i));
}
function go(i){ closeNav(); st.cur = Math.max(0, Math.min(ch.steps.length - 1, i)); save(); remember(); render(); window.scrollTo({top:0, behavior:"smooth"}); }
function complete(id){ const was = st.done[id]; st.done[id] = true; save(); progress(); renderNav();
  if (!was && F()) F().stepDone(ch.steps.filter(s => st.done[s.id]).length, ch.steps.length); }

// ---- 多形式の問題（2026-12-12。独自資格の実務形式に合わせる）----
// kind：single（1つ選ぶ。既定）／multi（すべて選ぶ。完全一致で正解）／order（並べ替え。choices の pos が正しい順）
// 答えは single は番号、multi と order は番号の配列。pre（事例の本文や図。HTML）は問題文の前に出す。exp は問題全体の解説
const QKIND = q => (q && q.kind) || "single";
const DRAFT = {};   // multi・order の答える前の選び途中（キーごと）
function isOk(q, a){
  if (a === undefined || a === null) return false;
  const kd = QKIND(q);
  if (kd === "multi") { if (!Array.isArray(a)) return false; const want = q.choices.map((c, k) => c.ok ? k : -1).filter(k => k >= 0); return a.length === want.length && want.every(k => a.includes(k)); }
  if (kd === "order") return Array.isArray(a) && a.length === q.choices.length && a.every((k, j) => (q.choices[k] || {}).pos === j + 1);
  return !!(q.choices[a] || {}).ok;
}
const KLABEL = {multi: "すべて選ぶ", order: "並べ替え"};
function correctKeys(q){
  const kd = QKIND(q);
  if (kd === "order") return q.choices.map((c, k) => ({k, p: c.pos})).sort((x, y) => x.p - y.p).map(x => KEYS[x.k]).join(" → ");
  return q.choices.map((c, k) => c.ok ? KEYS[k] : null).filter(Boolean).join("・");
}
function yourKeys(q, a){
  if (a === undefined || a === null) return tr("未回答");
  if (!Array.isArray(a)) return `${KEYS[a]}　${esc((q.choices[a] || {}).t || "")}`;
  return a.map(k => KEYS[k]).join(QKIND(q) === "order" ? " → " : "・");
}
// 選択肢のボタン（答える前・答えたあと）
function choicesHTML(q, a, key){
  const kd = QKIND(q), answered = a !== undefined && a !== null;
  if (kd === "single") return `<div class="choices">${q.choices.map((c, k) => {
    const cls = answered ? (c.ok ? "ok" : (k === a ? "ng" : "dim")) : "";
    return `<button class="ch ${cls}" data-k="${k}" ${answered ? "disabled" : ""}><span class="k">${KEYS[k]}</span><span>${esc(c.t)}</span></button>`; }).join("")}</div>`;
  const d = answered ? a : (DRAFT[key] || []);
  const btns = q.choices.map((c, k) => {
    const at = d.indexOf(k);
    let cls = at >= 0 ? "sel" : "";
    if (answered) cls = kd === "multi" ? (c.ok ? (at >= 0 ? "ok" : "ok miss") : (at >= 0 ? "ng" : "dim")) : (c.pos === at + 1 ? "ok" : "ng");
    const mark = kd === "order" && at >= 0 ? `${at + 1}` : KEYS[k];
    return `<button class="ch ${cls}" data-k="${k}" aria-pressed="${at >= 0}" ${answered ? "disabled" : ""}><span class="k">${mark}</span><span>${esc(c.t)}</span></button>`; }).join("");
  const hint = kd === "multi" ? tr("当てはまるものを<b>すべて</b>選んでから、「答える」を押してください（正解の数は1つとは限りません）。")
    : tr("正しい順に、上から押してください。押した順に番号が付きます。押し直すと、そこから後ろを取り消します。");
  const ready = kd === "multi" ? d.length > 0 : d.length === q.choices.length;
  return `${answered ? "" : `<p class="q-hint">${hint}</p>`}<div class="choices">${btns}</div>
    ${answered ? "" : `<div class="q-act"><button class="btn ghost q-reset" type="button" ${d.length ? "" : "disabled"}>${tr("選び直す")}</button><button class="btn q-submit" type="button" ${ready ? "" : "disabled"}>${tr("答える")}${kd === "order" ? `（${d.length} / ${q.choices.length}）` : ""}</button></div>`}`;
}
// 答えたあとの解説（multi・order）
function fbMany(q, a, pop){
  const right = isOk(q, a);
  return `<div class="fb ${right ? "is-ok" : "is-ng"} ${pop ? "pop" : ""}" role="status"><b class="${right ? "ok" : "ng"}"><span class="mark" aria-hidden="true"></span>${right ? tr("正解です") : tr("惜しい。正解は {k}", {k: correctKeys(q)})}</b>
    ${right ? "" : `<p class="why">${tr("あなたの答え　")}${yourKeys(q, a)}</p>`}
    ${q.exp ? `<p class="why">${esc(q.exp)}</p>` : ""}
    <ul class="others">${q.choices.map((c, k) => c.why ? `<li>${KEYS[k]}${tr("　")}${esc(c.why)}</li>` : "").join("")}</ul></div>`;
}
// ボタンの動き。commit(答え) で確定する。rerender() で描き直す
function bindQ(root, q, key, commit, rerender){
  const el = typeof root === "string" ? document.querySelector(root) : root; if (!el) return;
  const kd = QKIND(q);
  el.querySelectorAll(".ch:not([disabled])").forEach(b => b.onclick = () => {
    const k = +b.dataset.k;
    if (kd === "single") return commit(k);
    const d = DRAFT[key] = DRAFT[key] || [], j = d.indexOf(k);
    if (kd === "multi") { if (j >= 0) d.splice(j, 1); else d.push(k); }
    else if (j >= 0) d.splice(j); else d.push(k);
    const y = window.scrollY; rerender(); window.scrollTo(0, y);
  });
  const sb = el.querySelector(".q-submit"); if (sb) sb.onclick = () => { const d = (DRAFT[key] || []).slice(); delete DRAFT[key]; commit(kd === "multi" ? d.sort((x, y) => x - y) : d); };
  const rb = el.querySelector(".q-reset"); if (rb) rb.onclick = () => { delete DRAFT[key]; const y = window.scrollY; rerender(); window.scrollTo(0, y); };
}
const qPre = q => q.pre ? `<div class="q-pre prose">${q.pre}</div>` : "";
const qTag = q => `${KLABEL[QKIND(q)] ? `<span class="q-tag kind">${tr(KLABEL[QKIND(q)])}</span> ` : ""}<span class="q-tag">${q.tag}</span>`;

// 1ステップの理解チェック（checks は配列。古い章の check 1問にも対応）。1問目の解答キーは従来どおりステップID
const checksOf = s => s.checks || (s.check ? [s.check] : []);
const checkId = (s, k) => k === 0 ? s.id : `${s.id}-${k + 1}`;
function choiceBlock(qid, q, mode){
  const a = st.ans[qid], answered = a !== undefined;
  let fb = "";
  if (answered && QKIND(q) !== "single") fb = fbMany(q, a, qid === justQ);
  else if (answered){
    const right = q.choices[a].ok, correct = q.choices.findIndex(c => c.ok);
    fb = `<div class="fb ${right ? "is-ok" : "is-ng"} ${qid === justQ ? "pop" : ""}" role="status"><b class="${right ? "ok" : "ng"}"><span class="mark" aria-hidden="true"></span>${right ? tr("正解です") : tr("惜しい。正解は {k}", {k: KEYS[correct]})}</b>
      <p class="why">${esc(q.choices[a].why)}</p>
      ${right ? "" : `<p class="why"><b>${KEYS[correct]}${tr("　")}</b>${esc(q.choices[correct].why)}</p>`}
      <ul class="others">${q.choices.map((c, k) => (k === a || k === correct) ? "" : `<li>${KEYS[k]}${tr("　")}${esc(c.why)}</li>`).join("")}</ul>${q.exp ? `<p class="why">${esc(q.exp)}</p>` : ""}</div>`;
  }
  return `<div class="q" id="q-${qid}"><div class="q-head">${mode} ${qTag(q)}</div>${qPre(q)}
    <p class="q-text">${esc(q.q)}</p>${choicesHTML(q, a, "c:" + qid)}${fb}</div>`;
}
// 答えた選択肢が正解かどうか（ステップ内の練習問題）
function q_ok(qid, k){ const s = ch.steps[st.cur]; const cks = checksOf(s); const j = cks.findIndex((_, x) => checkId(s, x) === qid); return j >= 0 && isOk(cks[j], k); }
function bindChoices(qid, onAnswer){
  const s = ch.steps[st.cur], cks = checksOf(s), j = cks.findIndex((_, x) => checkId(s, x) === qid);
  bindQ(`#q-${qid}`, cks[j] || {}, "c:" + qid, a => { st.ans[qid] = a; justQ = qid; save(); if (F()) F().answered(!!q_ok(qid, a)); onAnswer && onAnswer(); },
    () => { const y = window.scrollY; render(); window.scrollTo(0, y); });
}
function figure(f){ return f ? `<figure><img src="${(window.FIGDATA || {})[ch.figures[f[0]]] || ch.figures[f[0]]}" alt="${esc(f[1])}" loading="lazy"><figcaption>${esc(f[1])}</figcaption></figure>` : ""; }
// 本文の中の図：段落のあいだに <!--fig:図の名前|説明--> と書くと、その位置に図を出す（1ステップに何枚でも置ける。図は ch.figures に登録する）
// 古い学習画面では、ただのコメントとして無視される
function inlineFigs(html){ return (html || "").replace(/<!--fig:([\w-]+)\|([^>]*?)-->/g, (m, k, cap) => ch.figures && ch.figures[k] ? figure([k, cap]) : ""); }
function nav2(i, canNext){
  const last = i === ch.steps.length - 1;
  return `<div class="actions"><button class="btn ghost" id="prev" ${i === 0 ? "disabled" : ""}>${tr("← 前へ")}</button>
   ${last ? "" : `<button class="btn ${ch.steps[i + 1].kind === "test" ? "warm" : ""}" id="next">${tr(canNext ? (ch.steps[i + 1].kind === "test" ? "章末テストへ →" : "次へ →") : "答えずに次へ")}</button>`}</div>`;
}
// ご意見を送る（受け口は1つ：feedback/ のページ。どこから来たかを付ける）
// 問題の分析のため、解き終わった1回ぶんの選択を名前なしで送る（だれの解答かは送らない。失敗しても学習には影響しない）
// 2回目からの解き直しは、set_id の末尾に ":r" を付けて1回目と分ける（分析は1回目だけを数える。ops/items/analyze.py）
function logAnswers(kind, setId, qs, picks, retry){
  if (INTL) return;   // 問題の分析は日本語の講座だけ（訳の問題を混ぜない）
  if (window.S2D && S2D.store && S2D.store.isInternal && S2D.store.isInternal()) return;   // 運営の人の解答は数えない（2026-12-12）
  if (window.S2D && S2D.store && S2D.store.isBot && S2D.store.isBot()) return;   // 機械の解答も数えない（2026-12-13）
  if (retry) setId += ":r";
  try {
    const items = qs.map((q, i) => { const p = picks(i); return {q: q.id || `${setId}-${i + 1}`, p: p === undefined ? null : (Array.isArray(p) ? p.join(",") : p), ok: isOk(q, p)}; });
    const score = items.filter(x => x.ok).length;
    const row = {course: CID, kind, set_id: setId, score, total: items.length, items};
    const src = (load("sdb-src-v1", null) || {}).s;   // はじめて来たときの経路（x・youtube など）。発信ごとの数字に使う
    const send = r => fetch("https://zwzmcagvyjtxgtvegcxn.supabase.co/rest/v1/answer_log", {method: "POST", keepalive: true,
      headers: {apikey: "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8", "Content-Type": "application/json", Prefer: "return=minimal"},
      body: JSON.stringify(r)});
    // src の列がまだ無い（supabase/metrics.sql を実行する前）ときは、src を外して送り直す
    (src ? send(Object.assign({src}, row)).then(res => { if (!res.ok) return send(row); }) : send(row)).catch(() => {});
  } catch (e) {}
}
// 解き直しのボタン（スマホでは横いっぱい。親指で押しやすいよう、問題のすぐ下や結果のすぐ上に置く）
function redoBtn(id, label){
  return `<div class="redo"><button type="button" class="btn ghost redo-btn" id="${id}"><span aria-hidden="true">↺</span> ${label}</button></div>`;
}
// 結果を X と LINE で知らせる＋LINE の記事の配信へ誘う。メールを使わずに、続けてもらうことと紹介を促す
// ログインしていれば、リンクに本人の紹介の番号（?ref=）を付ける（紹介された人の初回が560円引き）
const SITE = new URL(ROOT, location.href).href;   // サイトのいちばん上（独自ドメインでも前のアドレスでも合う）
function shareLine(msg){
  const id = "sh" + Math.random().toString(36).slice(2, 8);
  const base = CID === "sdb" ? SITE : SITE + "courses/" + CID + "/";
  const links = url => `<a class="btn ghost" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(msg)}&url=${encodeURIComponent(url)}">X で知らせる</a>
    <a class="btn ghost" target="_blank" rel="noopener" href="https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}">LINE で送る</a>`;
  setTimeout(async () => {   // 紹介の番号が取れたら、リンクを差し替える
    try {
      const A = window.S2D && window.S2D.auth; if (!A || !A.user || CID !== "sdb") return;
      const sb = await A.client(); const {data: code} = await sb.rpc("my_ref_code");
      const el = document.getElementById(id); if (el && code) { el.innerHTML = links(base + "?ref=" + code); el.insertAdjacentHTML("afterend", `<p class="note" style="margin:6px 0 0">このリンクから友だちが初めて会員になると、友だちの初回は560円引き、あなたにも560円分の割引が付きます（<a href="${ROOT}terms/#referral">紹介の決まり</a>）。</p>`); }
    } catch(e) {}
  }, 0);
  return `<section class="share-box" style="margin-top:22px;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:#fff">
    <p style="margin:0 0 8px;font-weight:600">一緒に学ぶ人を誘う</p><div class="row" id="${id}" style="gap:8px;flex-wrap:wrap">${links(base)}</div>
    ${INTL ? "" : `<p style="margin:12px 0 0;font-size:14px">検定の範囲の話が、ニュースや活用事例でどう使われているか。新しい記事を LINE で週2回お届けします（無料・登録はボタン1つ）。分からないことは、LINE のトークでサットAIに質問もできます。<a class="btn small" target="_blank" rel="noopener" data-line="learn-share" href="https://line.me/R/ti/p/@690hrwei">LINE で受け取る・質問する</a></p>`}</section>`;
}
function fbLine(where){
  const url = INTL ? `${LROOT}?from=${encodeURIComponent(where)}#feedback` : `${ROOT}feedback/?from=${encodeURIComponent(where)}`;
  return `<p class="note fb-line" style="margin-top:18px">${tr("講座への感想・要望・使いにくい所を、いつでもお寄せください。")}<a href="${url}">${tr("ご意見を送る")}</a>${tr("（1分・名前もメールも不要）")}</p>`;
}
// 分からない所を質問する・誤りを知らせる（質問のページに、章とステップの番号を入れて開く）
// 社内に聞ける人がいない人（場面1）が、学んでいる最中に聞ける場所があると分かるように、質問できることを先に書く（2026-12-14）
// 検定対策講座のほかは、講座の名前を頭に付ける（「第1章 s4」だけでは、答える側にどの講座か分からない。2026-12-18）
const where = () => COURSE.single ? ch.title : `${CID === "sdb" || INTL ? "" : COURSE.title + " "}${chName(ch.no)}`;
function reportLink(i){
  const s = ch.steps[i];
  const ref = encodeURIComponent(`${where()} ${s.id}`);
  if (INTL) return `<p class="note" style="margin-top:14px"><a href="${LROOT}?from=${ref}#feedback">${tr("この内容の誤り・分かりにくい所を知らせる")}</a></p>`;
  return `<p class="note ask-line" style="margin-top:14px">分からない所があれば、<a href="${ROOT}ask/?topic=study&ref=${ref}">このステップについて質問する</a>（無料。AI が講座の本文と公開の資料をもとに根拠を付けて、通常1日以内にメールでお答えします。AI で答えられない内容は運営者がお返事します）。誤りや分かりにくい所のお知らせも同じ所からどうぞ。</p>`;
}
function bindNav2(i){ const p = $("#prev"), n = $("#next"); if (p) p.onclick = () => go(i - 1); if (n) n.onclick = () => { if (!checksOf(ch.steps[i]).length) complete(ch.steps[i].id); go(i + 1); }; }

// ---- 音声解説（試験的。course.js の章に audio: "assets/audio/chNN/" がある章だけ） ----
// 2026-12-18 成長の打ち手：通勤中に耳で聞く人のため、音声を画面の外の1つの Audio で流す（問題に答えたりステップを替えたりして画面を描き直しても止まらない）。
// 終わったら同じ章の次のステップを続けて流し、画面もそのステップへ進める（「続けて聞く」。既定は入。sdb-listen-v1）。速さは次のステップでも保つ。
// ロック画面・イヤホンの操作（MediaSession）に、ステップの題名と前後への移動を出す（実機の iPhone・Android でロック中の自動の続きはまだ確かめていない）。章の画面を離れたら止める
const audioIndex = {};
const LISTEN_KEY = "sdb-listen-v1";
const LS = {au: null, dir: "", chObj: null, step: "", ix: null, ended: false};
const listenPref = () => Object.assign({rate: 1, cont: true}, load(LISTEN_KEY, {}));
const mmss = t => { t = Math.max(0, Math.floor(t || 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
function listenSlot(ch, s){
  const meta = COURSE.chapters.find(c => c.id === ch.id) || {};
  if (!meta.audio || s.kind) return "";
  setTimeout(() => fillListen(meta.audio, s.id), 0);
  return `<div class="listen" id="listen" data-step="${esc(s.id)}"></div>`;
}
function listenAudio(){
  if (LS.au) return LS.au;
  const au = LS.au = new Audio();
  au.preload = "none";
  ["play", "pause", "timeupdate", "loadedmetadata", "durationchange"].forEach(ev => au.addEventListener(ev, syncListen));
  au.addEventListener("ended", listenNext);
  const MS = navigator.mediaSession;
  if (MS) {
    const set = (a, f) => { try { MS.setActionHandler(a, f); } catch(e) {} };
    set("play", () => au.play().catch(() => {}));
    set("pause", () => au.pause());
    // 15秒の送り・戻しは画面のボタンだけにする（iPhone のロック画面は、送り・戻しがあると前後のステップへの移動を出さないため）
    set("previoustrack", () => { const p = listenNeighbor(-1); if (p) listenPlay(p.id, true); });
    set("nexttrack", () => { const n = listenNeighbor(1); if (n) listenPlay(n.id, true); });
  }
  return au;
}
// 同じ章の、音声のある前後のステップ
function listenNeighbor(d){
  const c = LS.chObj, ix = LS.ix;
  if (!c || !ix) return null;
  const list = c.steps.filter(x => !x.kind && ix.steps[x.id]);
  const k = list.findIndex(x => x.id === LS.step);
  return k < 0 ? null : list[k + d] || null;
}
function listenPlay(step, follow){
  const au = listenAudio(), was = LS.step;
  if (step !== LS.step || !au.src) { au.src = ROOT + LS.dir + step + ".mp3"; LS.step = step; }
  LS.ended = false;
  au.playbackRate = listenPref().rate;
  au.play().catch(() => {});
  const s = LS.chObj.steps.find(x => x.id === step) || {};
  if (navigator.mediaSession && window.MediaMetadata) {
    try { navigator.mediaSession.metadata = new MediaMetadata({title: s.title || "", artist: chLabel(LS.chObj), album: COURSE.title, artwork: [{src: ROOT + "assets/brand/satai-icon.png", sizes: "512x512", type: "image/png"}]}); } catch(e) {}
  }
  // 見ていたのが前のステップなら、画面も聞いているステップへ進める
  if (follow && ch === LS.chObj && ch.steps[st.cur] && ch.steps[st.cur].id === was) { const j = ch.steps.findIndex(x => x.id === step); if (j >= 0) go(j); }
  syncListen();
}
function listenNext(){
  const n = listenPref().cont && listenNeighbor(1);
  if (n) return listenPlay(n.id, true);
  LS.ended = true; syncListen();
}
// 画面の箱（いま見ているステップの音声のときだけ）を、再生の状態に合わせる
function syncListen(){
  const box = $("#listen");
  if (!box || !LS.au) return;
  const au = LS.au, mine = box.dataset.step === LS.step && ch === LS.chObj;
  const other = box.querySelector(".listen-other");
  if (other) {
    const s = LS.chObj && LS.chObj.steps.find(x => x.id === LS.step);
    other.hidden = mine || au.paused || !s;
    if (s && !other.hidden) other.querySelector("span").textContent = `「${s.title}」の音声を再生中`;
  }
  if (!mine) return;
  const pl = box.querySelector(".listen-player"), btn = box.querySelector(".listen-btn");
  if (!pl) return;
  if (pl.hidden && !au.paused) { pl.hidden = false; btn.setAttribute("aria-expanded", "true"); }
  const play = box.querySelector(".lp-play"), seek = box.querySelector(".lp-seek");
  play.textContent = au.paused ? "▶" : "❚❚";
  play.setAttribute("aria-label", au.paused ? "再生" : "一時停止");
  const dur = isFinite(au.duration) ? au.duration : Number(seek.max) || 0;
  seek.max = String(Math.max(1, Math.round(dur)));
  if (!seek.matches(":active")) seek.value = String(Math.floor(au.currentTime || 0));
  box.querySelector(".lp-time").textContent = `${mmss(au.currentTime)} / ${mmss(dur)}`;
  const end = box.querySelector(".lp-end");
  end.hidden = !LS.ended || !!listenNeighbor(1);
}
function fillListen(dir, step){
  const box = $("#listen");
  if (!box || box.dataset.step !== step) return;
  const idx = audioIndex[dir] || (audioIndex[dir] = fetch(ROOT + dir + "index.json").then(r => r.ok ? r.json() : null).catch(() => null));
  idx.then(ix => {
    const sec = ix && ix.steps && ix.steps[step];
    if (!sec || !box.isConnected) { box.remove(); return; }
    const m = Math.max(1, Math.round(sec / 60)), pref = listenPref();
    box.innerHTML = `<button type="button" class="listen-btn" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg><span>音声で聞く（約${m}分）</span></button>
      <p class="listen-other" hidden><span></span><button type="button" class="lp-stop">止める</button></p>
      <div class="listen-player" hidden>
      <div class="lp-row"><button type="button" class="lp-play" aria-label="再生">▶</button><button type="button" class="lp-back">15秒戻る</button>
        <input type="range" class="lp-seek" min="0" max="${sec}" step="1" value="0" aria-label="再生の位置"><span class="lp-time">0:00 / ${mmss(sec)}</span></div>
      <div class="listen-rate" role="group" aria-label="再生の速さ">${[1, 1.25, 1.5].map(r => `<button type="button" data-rate="${r}" aria-pressed="${r === pref.rate}">${r}倍</button>`).join("")}</div>
      <label class="lp-cont"><input type="checkbox" ${pref.cont ? "checked" : ""}> 終わったら次のステップを続けて聞く（画面も進みます）</label>
      <p class="lp-end" hidden>この${UNIT}の音声は、ここまでです。</p>
      <p class="listen-credit">試験公開中の音声解説です。本文をそのまま読み上げています。多くのブラウザでは、画面を消したり、ほかのアプリに切り替えたりしても聞けます（LINE などのアプリの中で開いているときは止まることがあります）。多くの端末では、ロック画面やイヤホンで止める・再生ができます。画面を消しているあいだに次のステップへ続くか、前後のステップへ移れるかは、端末によります。音声は ${esc(ix.credit || "")}</p></div>`;
    const btn = box.querySelector(".listen-btn"), pl = box.querySelector(".listen-player");
    const mine = () => LS.step === step && LS.chObj === ch;
    const start = () => { if (!mine()) { listenAudio().pause(); LS.dir = dir; LS.chObj = ch; LS.ix = ix; LS.step = ""; } listenPlay(step, false); };
    btn.onclick = () => { const open = pl.hidden; pl.hidden = !open; btn.setAttribute("aria-expanded", String(open)); if (open) start(); else if (mine()) LS.au.pause(); };
    box.querySelector(".lp-play").onclick = () => { if (mine() && !LS.au.paused) LS.au.pause(); else start(); };
    box.querySelector(".lp-back").onclick = () => { if (mine()) LS.au.currentTime = Math.max(0, LS.au.currentTime - 15); };
    box.querySelector(".lp-seek").oninput = e => { if (mine()) LS.au.currentTime = Number(e.target.value); };
    box.querySelector(".lp-stop").onclick = () => { if (LS.au) LS.au.pause(); };
    box.querySelector(".lp-cont input").onchange = e => store(LISTEN_KEY, Object.assign(listenPref(), {cont: e.target.checked}));
    box.querySelectorAll("[data-rate]").forEach(b => b.onclick = () => {
      const r = Number(b.dataset.rate);
      store(LISTEN_KEY, Object.assign(listenPref(), {rate: r}));
      if (LS.au) LS.au.playbackRate = r;
      box.querySelectorAll("[data-rate]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    });
    syncListen();
  });
}

// ---- 解説の動画（検定対策講座の日本語の画面だけ。build.py の write_step_videos が learn/videos.js に書く。動画の無いステップは出さない） ----
function videoSlot(ch, s){
  const v = LANG === "ja" && CID === "sdb" && !s.kind && (window.SDB_VIDEOS || {})[`${ch.id}/${s.id}`];
  if (!v) return "";
  return `<p class="step-video"><a href="${esc(v.url)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><span>解説動画で見る（YouTube・無料）</span></a></p>`;
}
// ---- このステップについて AI に聞く（2026-12-14 佐藤さんの依頼。記事のページの assets/ask-ai.js・build.py の ask_ai と同じ行き先）----
// ai/?about=<学習画面の場所>#<章>/<ステップ> へ。ai/ の入力欄の上に「講座『…』について質問する ×」の札が付き、AI はそのステップを先に使って答える。
// 会員の章の本文は、ai-chat が読める人の回答にだけ使う（読めない人には題名とリンクだけ）。日本語の学習画面だけ
const ASK_OK = /^[A-Za-z0-9][A-Za-z0-9_\-\/]*(\?id=[a-z0-9\-]+)?(#[A-Za-z0-9_\-\/]+)?$/;
function askAI(s){
  if (INTL) return "";
  const A = COURSE.ai || {};
  let base = location.pathname;
  try { base = base.slice(new URL(ROOT, location.href).pathname.length); } catch(e) {}
  const url = A.url || `${base}#${ch.id}/${s.id}`;
  if (!ASK_OK.test(url)) return "";
  const title = A.title ? A.title(s) : COURSE.single ? s.title : `${chName(ch.no)} ${s.title}`;
  const p = new URLSearchParams({about: url, t: title.slice(0, 120), k: A.kind || "講座"});
  return `<a class="ask-ai" href="${ROOT}ai/?${esc(p.toString())}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 4.6L18.5 9.5l-4.7 1.9L12 16l-1.8-4.6L5.5 9.5l4.7-1.9z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg><span>${esc(A.label || "このステップについてサットAIに聞く")}</span><span class="go" aria-hidden="true">→</span></a>`;
}

function render(){
  document.body.dataset.view = "chapter";
  $("#crumb").innerHTML = `<a href="${HOME}">${esc(COURSE.title)}</a><b>${esc(COURSE.single ? (ch.steps[st.cur] || {}).title || ch.title : chLabel(ch))}</b>`;
  $("#prog").hidden = false; $("#tocbtn").hidden = false;
  renderNav(); progress();
  const i = st.cur, s = ch.steps[i];
  // 章末テストの無い章（宇宙業界の仕事入門）もあるので、ステップの数はテストを除いて数える
  const NS = ch.steps.filter(x => x.kind !== "test").length;
  // 有料サイトでは、買っていない章の無料ステップ以外を購入の案内に差し替える（assets/buy.js）
  if (window.SDB_HOOKS && SDB_HOOKS.locked && SDB_HOOKS.locked(ch, s)) return SDB_HOOKS.renderLocked(ch, s, i);
  if (s.kind === "test") return renderTest();
  // 読むだけの章（レポート）は、開いたステップを読んだことにする
  if (COURSE.markOnView && !st.done[s.id]) { st.done[s.id] = true; save(); progress(); renderNav(); }
  let html = `<div class="eyebrow">STEP ${i + 1} / ${NS}</div><h2>${esc(s.title)}</h2>
   <div class="meta"><span>${tr("読む目安 約{n}分", {n: s.min})}</span>${ch.skill ? `<span>${tr("測る力　")}${esc(ch.skill)}</span>` : ""}</div>
   <div class="step-tools">${askAI(s)}${listenSlot(ch, s)}</div>${videoSlot(ch, s)}
   <div class="prose${ch.look ? " look-" + esc(ch.look) : ""}">${s.lead ? `<p class="lead">${esc(s.lead)}</p>` : ""}${inlineFigs(s.body)}</div>${figure(s.fig)}`;
  const cks = checksOf(s);
  cks.forEach((q, k) => { html += choiceBlock(checkId(s, k), q, cks.length > 1 ? tr("練習問題 {a} / {b}", {a: k + 1, b: cks.length}) : tr("理解チェック")); });
  if (s.kind === "sim" && ch.interactive) html += ch.interactive.html();
  if (s.kind === "tf") html += tfHTML(s);
  // 練習問題のあとに出す本文（「自分の言葉で説明してください」の問いなど）
  if (s.after) html += `<div class="prose after">${s.after}</div>`;
  const canNext = cks.every((_, k) => st.ans[checkId(s, k)] !== undefined);
  // 解き直し：画面の上の選択と正誤だけを消す。ステップの完了と進み具合はそのまま（1回目の学習は済んでいるため）
  const anyAns = cks.some((_, k) => st.ans[checkId(s, k)] !== undefined) || (s.kind === "tf" && Object.keys(st.tf).length > 0);
  if (anyAns) html += redoBtn("redo", cks.length + (s.kind === "tf" ? s.tf.length : 0) > 1 ? tr("答えを消して、問題を解き直す") : tr("答えを消して、解き直す"));
  html += askAI(s).replace('class="ask-ai"', 'class="ask-ai end"') + nav2(i, canNext) + reportLink(i) + (i === ch.steps.length - 1 ? fbLine(`${where()}の最後`) : "");
  if (i === 0) html = `<div class="notice">${COURSE.disclaimer}</div>` + html;
  if (i === NS - 1) html += srcHTML();
  $("#view").innerHTML = html;
  cks.forEach((_, k) => bindChoices(checkId(s, k), () => { if (cks.every((_, j) => st.ans[checkId(s, j)] !== undefined)) complete(s.id); const y = window.scrollY; render(); window.scrollTo(0, y); }));
  if (s.kind === "sim" && ch.interactive) ch.interactive.bind();
  if (s.kind === "tf") bindTf(s);
  if ($("#redo")) $("#redo").onclick = () => {
    cks.forEach((_, k) => { delete st.ans[checkId(s, k)]; });
    if (s.kind === "tf") st.tf = {};
    save(); render();
    const q = document.querySelector("#view .q, #view .tf");
    if (q) q.scrollIntoView({behavior:"smooth", block:"start"});
    if (F()) F().toast(tr("答えを消しました。もう一度解いてみましょう（完了の印はそのままです）"), "");
  };
  // 比較表（table.cmp）は、スマホで行をカードにするとき、各セルに列見出しを出す
  document.querySelectorAll("#view table.cmp").forEach(t => { const hs = [...t.querySelectorAll("thead th")].map(h => h.textContent.trim());
    t.querySelectorAll("tbody tr").forEach(r => [...r.children].forEach((c, k) => { if (c.tagName === "TD" && hs[k]) c.dataset.label = hs[k]; })); });
  bindNav2(i);
  justQ = null; justTf = null;
}

// ---- ○✕ ----
function tfHTML(s){
  return `<div class="tf">${s.tf.map((r, k) => {
    const a = st.tf[k];
    const okb = a === undefined ? "" : (a === true ? (r.a ? "ok" : "ng") : "");
    const ngb = a === undefined ? "" : (a === false ? (!r.a ? "ok" : "ng") : "");
    return `<div class="tf-row ${a === undefined ? "" : a === r.a ? "is-ok" : "is-ng"}"><p>${esc(r.s)}</p><div class="tf-btns">
      <button data-k="${k}" data-v="1" class="${okb}" aria-label="${tr("○")}" ${a !== undefined ? "disabled" : ""}>${tr("○")}</button>
      <button data-k="${k}" data-v="0" class="${ngb}" aria-label="${tr("✕")}" ${a !== undefined ? "disabled" : ""}>${tr("✕")}</button></div>
      ${a !== undefined ? `<p class="exp ${a === r.a ? "is-ok" : "is-ng"} ${k === justTf ? "pop" : ""}">${a === r.a ? tr("正解。") : tr("答えは {a}。", {a: tr(r.a ? "○" : "✕")})}${esc(r.why)}</p>` : ""}</div>`;
  }).join("")}</div>`;
}
function bindTf(s){
  document.querySelectorAll(".tf-btns button").forEach(b => b.onclick = () => {
    const k = +b.dataset.k; st.tf[k] = b.dataset.v === "1"; justTf = k; save();
    if (F()) F().answered(st.tf[k] === s.tf[k].a);
    if (s.tf.every((_, k) => st.tf[k] !== undefined)) complete(s.id);
    const y = window.scrollY; render(); window.scrollTo(0, y);
  });
}

// ---- 章末テスト ----
function renderTest(){
  clearInterval(timer);
  const t = st.test;
  if (!t || t.phase === "intro") return testIntro();
  if (t.phase === "q") return testQ();
  return testResult();
}
function testIntro(){
  const prev = st.test && st.test.last, T = ch.test;
  $("#view").innerHTML = `<div class="eyebrow">${tr("章末テスト")}</div><h2>${COURSE.allAccess ? `章末テスト ${T.length}問` : tr("練習問題　4択で{n}問", {n: T.length})}</h2>
   <div class="prose"><p class="lead">${tr(T.some(q => QKIND(q) !== "single") ? "4択から1つ選ぶ問題のほか、すべて選ぶ・並べ替えの問題もあります。" : "4択から1つ。")}${PACE.text}${tr("時間は目安として表示しますが、止まりません。")}</p>
   <p>${tr("終わると、点数と、選んだ選択肢ごとの解説が出ます。間違えた問題は「復習リスト」に入り、あとで解き直せます。")}</p></div>
   ${prev !== undefined && prev !== null ? `<p class="meta"><span>${tr("前回の結果　{n} / {t} 問", {n: prev, t: T.length})}</span></p>` : ""}
   <div class="actions"><button class="btn ghost" id="prev">${tr("← 前へ")}</button>
   <div style="display:flex;gap:10px;flex-wrap:wrap">${st.wrong.length ? `<button class="btn ghost" id="retry">${tr("復習リスト（{n}問）", {n: st.wrong.length})}</button>` : ""}<button class="btn warm" id="start">${tr(prev !== undefined && prev !== null ? "もう一度解く" : "始める")}</button></div></div>`;
  $("#prev").onclick = () => go(st.cur - 1);
  $("#start").onclick = () => startTest(T.map((_, k) => k));
  if ($("#retry")) $("#retry").onclick = () => startTest(st.wrong.slice());
}
function startTest(list){ st.test = {phase:"q", list, at:0, picks:{}, last:st.test && st.test.last}; save(); renderTest(); }
function testQ(){
  const t = st.test, qi = t.list[t.at], q = ch.test[qi], a = t.picks[qi], answered = a !== undefined;
  const right = answered && isOk(q, a);
  const single = QKIND(q) === "single";
  $("#view").innerHTML = `<div class="tbar" aria-hidden="true"><i style="width:${Math.round(t.at / t.list.length * 100)}%"></i></div><div class="test-top"><div class="eyebrow">${tr("章末テスト")}　${t.at + 1} / ${t.list.length}</div>
   <div class="pace" id="pace"><span>${tr("目安 {n}秒", {n: PACE.sec})}</span><span class="ring"><i id="ring"></i></span><span id="sec">${PACE.sec}</span></div></div>
   <div class="q" id="tq" style="margin-top:8px"><div class="q-head">${tr("問{n}", {n: t.at + 1})} ${qTag(q)}</div>${qPre(q)}
   <p class="q-text">${esc(q.q)}</p>${choicesHTML(q, a, "t:" + qi)}
   ${answered ? (single ? `<div class="fb ${right ? "is-ok" : "is-ng"} ${justT === qi ? "pop" : ""}" role="status"><b class="${right ? "ok" : "ng"}"><span class="mark" aria-hidden="true"></span>${tr(right ? "正解" : "不正解")}</b><p class="why">${esc(q.choices[a].why)}</p></div>` : fbMany(q, a, justT === qi)) : ""}</div>
   <div class="actions"><span></span>${answered ? `<button class="btn ${t.at === t.list.length - 1 ? "warm" : ""}" id="tnext">${tr(t.at === t.list.length - 1 ? "結果を見る" : "次の問題 →")}</button>` : ""}</div>`;
  bindQ("#tq", q, "t:" + qi, v => { clearInterval(timer); testQ.at = null; t.picks[qi] = v; justT = qi; save(); if (F()) F().answered(isOk(q, v)); testQ(); justT = null; },
    () => testQ());
  if ($("#tnext")) $("#tnext").onclick = () => { if (t.at === t.list.length - 1) { t.phase = "done"; justFinished = true; } else t.at++; save(); renderTest(); window.scrollTo(0, 0); };
  clearInterval(timer);
  if (!answered){
    // すべて選ぶ・並べ替えの選び途中で描き直しても、目安の時間は最初から数え直さない
    if (testQ.at !== qi) { testQ.at = qi; testQ.t0 = Date.now(); }
    let left = PACE.sec - Math.floor((Date.now() - testQ.t0) / 1000); const ring = $("#ring"), sec = $("#sec"), pace = $("#pace");
    timer = setInterval(() => { left--; sec.textContent = left >= 0 ? left : "+" + (-left); ring.style.width = Math.max(0, left / PACE.sec * 100) + "%"; if (left < 0) pace.classList.add("over"); if (left < -600) clearInterval(timer); }, 1000);
  }
}
function testResult(){
  const t = st.test, T = ch.test;
  const rows = t.list.map(qi => ({qi, q:T[qi], a:t.picks[qi], ok:isOk(T[qi], t.picks[qi])}));
  const n = rows.filter(r => r.ok).length;
  const wrong = rows.filter(r => !r.ok).map(r => r.qi);
  const full = t.list.length === T.length;
  st.wrong = Array.from(new Set(full ? wrong : st.wrong.filter(x => !rows.find(r => r.qi === x && r.ok))));
  const prevBest = st.best || 0;
  // 通しで解いたのが2回目からなら、分析の記録で1回目と分ける（前回の点が残っているかで見分ける）
  const retry = (t.last !== undefined && t.last !== null) || !!st.testLogged;
  if (full && justFinished) { logAnswers("test", ch.id, t.list.map(qi => T[qi]), i => t.picks[t.list[i]], retry); st.testLogged = true; }
  if (full) { t.last = n; st.best = Math.max(prevBest, n); }
  complete("test"); save();
  const rate = Math.round(n / t.list.length * 100);
  if (justFinished && F()) {
    justFinished = false;
    if (full && prevBest && n > prevBest) setTimeout(() => F().milestone(tr("<b>自己ベスト更新</b>　{a} → {b}問", {a: prevBest, b: n})), 300);
    else if (full && rate >= 70) setTimeout(() => F().milestone(tr("<b>合格ラインの70%を超えました</b>")), 300);
    else if (!full && n === t.list.length) setTimeout(() => F().milestone(tr("<b>復習した問題をすべて正解しました</b>")), 300);
    else setTimeout(() => F().toast(tr("おつかれさまでした。<b>間違えた問題の解説</b>から見直しましょう"), ""), 300);
  }
  $("#view").innerHTML = `<div class="eyebrow">${tr(full ? "章末テストの結果" : "復習の結果")}</div><h2>${tr(rate >= 70 ? "この章は合格ラインです" : "もう一度、本文に戻りましょう")}</h2>
   ${redoBtn("again2", tr("答えを消して、最初から解き直す"))}
   <div class="score"><div class="ring ${rate >= 70 ? "pass" : ""}" style="--p:${rate}"><div class="big">${n}<small> / ${t.list.length}</small></div></div>
   <div class="prose"><p style="margin:0">${tr("正答率 {n}%。検定の合格ラインは公開されていないので、この講座では<b>章ごとに70%</b>を目安にしています。", {n: rate})}</p></div></div>
   <ol class="rev">${rows.map(r => `<li><span class="mk ${r.ok ? "ok" : "ng"}">${r.ok ? "○" : "✕"}</span>${esc(r.q.q)}
     <details ${r.ok ? "" : "open"}><summary>${tr("解説")}</summary>
      ${QKIND(r.q) !== "single" ? revMany(r) : `<p>${tr("あなたの答え　")}${KEYS[r.a]}　${esc(r.q.choices[r.a].t)}<br>${esc(r.q.choices[r.a].why)}</p>
      ${r.ok ? "" : `<p>${tr("正解　")}${KEYS[r.q.choices.findIndex(c => c.ok)]}　${esc(r.q.choices.find(c => c.ok).t)}<br>${esc(r.q.choices.find(c => c.ok).why)}</p>`}`}
     </details></li>`).join("")}</ol>
   <div class="actions"><button class="btn ghost" id="again">${tr("最初から解き直す")}</button>
   ${st.wrong.length ? `<button class="btn warm" id="wr">${tr("間違えた問題だけ（{n}問）", {n: st.wrong.length})}</button>` : `<a class="btn" href="${HOME}">${tr("講座トップへ")}</a>`}</div>
   ${srcHTML()}`;
  $("#view").insertAdjacentHTML("beforeend", (INTL ? "" : shareLine(`衛星データの講座、第${ch.no}章「${ch.title}」の章末テストを解きました`)) + fbLine(`${chName(ch.no)}の章末テストの結果`));
  $("#again").onclick = $("#again2").onclick = () => { startTest(T.map((_, k) => k)); window.scrollTo(0, 0); };
  if ($("#wr")) $("#wr").onclick = () => startTest(st.wrong.slice());
}
// 結果の一覧の解説（multi・order）
function revMany(r){
  const q = r.q;
  return `<p>${tr("あなたの答え　")}${yourKeys(q, r.a)}${r.ok ? "" : `<br>${tr("正解　")}${correctKeys(q)}`}</p>${q.exp ? `<p>${esc(q.exp)}</p>` : ""}
    <ul class="others">${q.choices.map((c, k) => `<li>${KEYS[k]}　${esc(c.t)}${c.why ? `<br>${esc(c.why)}` : ""}</li>`).join("")}</ul>`;
}
function srcHTML(){
  const one = s => typeof s === "string" ? esc(s)
    : `${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.t)}</a>` : esc(s.t)}${s.checked ? tr("（{d} 確認）", {d: esc(s.checked)}) : ""}`;
  if (ch.noSources) return "";
  if (!(ch.sources || []).length) return `<p class="note">${esc(ch.sourceNote || tr("問題の場面はすべて架空です。"))}</p>`;
  return `<p class="note"><b>${tr("出典")}</b><br>${ch.sources.map((s, k) => `[${k + 1}] ${one(s)}`).join("<br>")}<br>${tr("問題の場面はすべて架空です。")}</p>`; }

// ---- 目次（ステップ一覧）は、読むあいだは閉じておき、必要なときだけ開く ----
$("#tocbtn").onclick = () => document.body.classList.contains("navopen") ? closeNav() : openNav();
$("#scrim").onclick = closeNav;
// ---- キーボード：1〜4（A〜D）で選ぶ、→ で次へ、Esc で目次を閉じる ----
document.addEventListener("keydown", e => {
  if (e.key === "Escape") return closeNav();
  if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || "")) return;
  const k = "1234".indexOf(e.key) >= 0 ? "1234".indexOf(e.key) : "abcd".indexOf((e.key || "").toLowerCase());
  if (k >= 0) { const q = [...document.querySelectorAll("#view .q")].find(x => x.querySelector(".ch:not([disabled])")); const btns = q ? [...q.querySelectorAll(".ch:not([disabled])")] : []; if (btns[k]) { e.preventDefault(); btns[k].click(); } return; }
  if (e.key === "ArrowRight") { const n = $("#tnext") || $("#next") || $("#mx-next"); if (n) { e.preventDefault(); n.click(); } }
  if (e.key === "ArrowLeft") { const p = $("#prev") || $("#mx-prev"); if (p && !p.disabled) { e.preventDefault(); p.click(); } }
});
// 1ファイル版では章のデータを後ろに埋め込むので、ページを読み終えてから表示する
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", route); else route();
})();
