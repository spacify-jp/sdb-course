// 学習ページ（マイページ・学習フロー・コース・学習レポート・問題復習・用語検索・マイノート・メモ・チャレンジ・お知らせ・記録と設定）。
// 講座の目次は assets/outline.js（OUTLINE）、学習の記録は S2D.store（assets/store.js）から読む。
// 記録の形は学習画面（learn/engine.js、learn/focus.js）と同じ。キーは sdb- で始まる。
(function(){
"use strict";
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const ROOT = document.body.dataset.root || "./";
const PAGE = document.body.dataset.page;
const O = window.OUTLINE, DB = S2D.store;
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
const KEYS = ["A", "B", "C", "D"];
const CHS = O.chapters.filter(c => c.steps);
const EXAM = O.chapters.find(c => c.kind === "exam") || {mocks: []};
// 会員の章の印（会員になると、body.is-member で隠れる）
const lockTag = c => c && c.paid ? `<span class="lock-tag" title="会員プランで使えます">会員</span>` : "";
// 音声解説（course.js の章に audio: があるもの）。章の一覧の印と、講座のページのワッペン
const audioTag = c => c && c.audio ? `<span class="audio-tag" title="各ステップの本文を音声でも聞けます">音声</span>` : "";
function audioBadge(small){
  const nos = CHS.filter(c => c.audio).map(c => c.no);
  if (!nos.length) return "";
  const which = nos.map(n => `第${n}章`).join("・");
  return `<a class="audio-badge${small ? " small" : ""}" href="${ROOT}learn/#ch${String(nos[0]).padStart(2, "0")}" title="${which}は、各ステップの本文を音声でも聞けます"><span class="ab-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="3" y="13" width="4" height="7" rx="1.5"/><rect x="17" y="13" width="4" height="7" rx="1.5"/></svg></span><span class="ab-txt"><b>音声版解説あり</b><span>移動中も耳で楽々</span><small>${which}・1ステップ約3〜4分</small></span></a>`;
}
const learn = (id, step) => ROOT + "learn/#" + id + (step ? "/" + step : "");
const ICON = {
  review: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/><path d="M9 12l2 2 4-4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>',
  chart: '<path d="M4 20V11M10 20V5M16 20v-6M21 20H3"/>',
  diag: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/>',
  cards: '<rect x="3" y="7" width="13" height="13" rx="2"/><path d="M8 4h11a2 2 0 0 1 2 2v11"/>',
  note: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/>',
  sticky: '<path d="M4 4h16v10l-6 6H4z"/><path d="M14 20v-6h6"/>',
  quiz: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9.5 17h5"/>',
  chev: '<path d="M6 9l6 6 6-6"/>',
  rfp: '<path d="M5 4h10l4 4v12H5z"/><path d="M15 4v4h4"/><path d="M8 12h8M8 16h5"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
};
const ico = (n, cls) => `<svg class="${cls || "ico"}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

// ---------------------------------------------------------------- 記録を読む
const pad = n => String(n).padStart(2, "0");
const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; };
const today = () => dkey(new Date());
function focus(){ const v = DB.get("sdb-focus-v1", {}); v.days = v.days || {}; v.goal = v.goal || 3; return v; }
function streak(v){ v = v || focus(); let n = 0; const start = v.days[today()] ? 0 : 1; for (let i = start; ; i++) { if (v.days[dkey(daysAgo(i))]) n++; else break; } return n; }
function maxStreak(v){ v = v || focus(); const ks = Object.keys(v.days).sort(); let best = 0, run = 0, prev = null;
  ks.forEach(k => { const d = new Date(k + "T12:00:00"); run = prev && (d - prev) / 864e5 < 1.5 ? run + 1 : 1; best = Math.max(best, run); prev = d; }); return best; }
// 学習画面と同じ数え方で、今日の記録を1つ足す（問題復習で答えたとき）
function markAnswer(){ const v = focus(), t = today(); const d = v.days[t] = v.days[t] || {steps:0, answers:0}; d.answers++; DB.set("sdb-focus-v1", v); }
const chState = c => DB.get(c.storageKey, {}) || {};
function chProg(c){
  const s = chState(c), d = s.done || {}, n = c.steps.filter(x => d[x.id]).length;
  return {n, total: c.steps.length, pct: Math.round(n / c.steps.length * 100), st: s,
    last: s.test && s.test.last != null ? s.test.last : null, best: s.best || (s.test && s.test.last) || null, wrong: (s.wrong || []).length,
    mins: c.steps.filter(x => d[x.id]).reduce((a, x) => a + (x.min || 0), 0)};
}
const mocks = () => DB.get("sdb-mock-v1", {});
// 読み終えたい日（記録と設定で決める。sdb-focus-v1 の by）までの、1日あたりのステップ数の目安
function pace(v){
  v = v || focus(); if (!v.by) return null;
  const end = new Date(v.by + "T12:00:00"), now = daysAgo(0), days = Math.round((end - now) / 864e5) + 1;
  let left = 0, mins = 0; CHS.forEach(c => { const d = (chState(c).done) || {}; c.steps.forEach(x => { if (!d[x.id]) { left++; mins += x.min || 0; } }); });
  if (days < 1 || !left) return {by: v.by, days, left, mins, per: 0};
  return {by: v.by, days, left, mins, per: Math.ceil(left / days), perMin: Math.ceil(mins / days)};
}
function paceText(p){
  if (!p) return "";
  const md = `${+p.by.slice(5, 7)}/${+p.by.slice(8, 10)}`;
  if (!p.left) return `${md}までに読み終える目標：すべてのステップを終えました。章末テストと模擬試験で仕上げましょう。`;
  if (p.days < 1) return `${md}を過ぎました。<a href="${ROOT}my/settings/#pace">読み終えたい日を決め直す</a>`;
  return `${md}まで 今日を含めて<b>${p.days}日</b>・残り<b>${p.left}ステップ</b>（約${p.mins < 60 ? p.mins + "分" : Math.round(p.mins / 60) + "時間"}）→ 1日 <b>約${p.per}ステップ</b>（約${p.perMin}分）`;
}

const quizRec = () => DB.get("sdb-quiz-v1", null);
const lastOpen = () => DB.get("sdb-focus-last", null);
const reviewDB = () => Object.assign({items:{}, history:[], flags:{}}, DB.get("sdb-review-v1", {}));
const subjOf = no => O.subjects.find(s => s.no === no) || {};
const fmtDate = s => s ? String(s).slice(0, 10).replace(/-/g, "/") : "";
const bar = (pct, cls) => `<div class="pbar ${cls || ""}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>`;
function toast(msg){ let el = $("#toast2"); if (!el) { el = document.createElement("div"); el.id = "toast2"; el.className = "toast2"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.textContent = msg; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2200); }
const param = k => new URLSearchParams(location.search).get(k);

// ---------------------------------------------------------------- チャレンジ（マイページとチャレンジの画面で使う）
function challenges(){
  const v = focus(), progs = CHS.map(c => ({c, ...chProg(c)})), mk = mocks(), R = reviewDB();
  const stepsDone = progs.reduce((a, p) => a + p.n, 0), ms = maxStreak(v);
  const subjTouched = O.subjects.filter(s => progs.some(p => p.c.subject === s.no && p.n > 0)).length;
  const mockVals = Object.values(mk);
  const L = [
    {id:"first", t:"とりあえず1ステップ", d:"どの章でもよいので、1ステップを終える", v:Math.min(stepsDone, 1), g:1, go:learn(CHS[0].id)},
    {id:"quiz", t:"10問力試しを解く", d:"6科目から10問。どの章から始めるとよいかが分かります", v:quizRec() ? 1 : 0, g:1, go:ROOT + "learn/#quiz"},
    {id:"s3", t:"3日つづけて学ぶ", d:"1日1ステップか1問でも、学んだ日として数えます", v:Math.min(ms, 3), g:3, go:ROOT + "my/flow/"},
    {id:"ch1", t:"1つの章を終える", d:"章のステップと章末テストを、すべて終える", v:Math.max(0, ...progs.map(p => p.pct)) === 100 ? 1 : 0, g:1, go:ROOT + "my/course/"},
    {id:"t70", t:"章末テストで7割", d:"どれか1つの章末テストで、10問中7問以上", v:Math.min(Math.max(0, ...progs.map(p => p.best || 0)), 7), g:7, go:ROOT + "my/course/#test"},
    {id:"subj", t:"6科目すべてに手をつける", d:"科目ごとに、どれか1つの章を1ステップ以上", v:subjTouched, g:O.subjects.length, go:ROOT + "my/flow/"},
    {id:"s7", t:"7日つづけて学ぶ", d:"1週間、毎日少しずつ", v:Math.min(ms, 7), g:7, go:ROOT + "my/flow/"},
    {id:"rev3", t:"問題復習を3回", d:"間違えた問題を出し直して、3回解き終える", v:Math.min(R.history.length, 3), g:3, go:ROOT + "my/review/"},
    {id:"tests", t:"全章の章末テストを受ける", d:`${CHS.length}章すべての章末テストを、1回ずつ`, v:progs.filter(p => p.last != null).length, g:CHS.length, go:ROOT + "my/course/#test"},
    {id:"mock", t:"模擬試験を受ける", d:"50問・60分の模擬試験を、1回最後まで", v:mockVals.length ? 1 : 0, g:1, go:ROOT + "learn/#exam"},
    {id:"m70", t:"模擬試験で7割", d:"模擬試験で、50問中35問以上", v:Math.min(Math.max(0, ...mockVals.map(m => m.n)), 35), g:35, go:ROOT + "learn/#exam"},
    {id:"all", t:"全11章を終える", d:"すべての章のステップと章末テストを終える", v:progs.filter(p => p.pct === 100).length, g:CHS.length, go:ROOT + "my/flow/"},
  ];
  L.forEach(x => x.got = x.v >= x.g);
  return L;
}
const chalHTML = x => `<div class="chal ${x.got ? "got" : ""}"><div class="badge">${ico("trophy")}</div><div class="cb"><b>${esc(x.t)}</b><p>${esc(x.d)}</p>
  ${bar(x.v / x.g * 100, x.got ? "gold" : "")}<span style="font-size:11.5px;color:var(--muted)">${x.got ? "達成" : `${x.v} / ${x.g}`}</span></div>
  ${x.got ? "" : `<a class="btn small line" href="${x.go}">挑戦する</a>`}</div>`;

// ---------------------------------------------------------------- マイページ（講座トップ）
// 分野の講座（観測・測位・通信・気象と分野をまたぐ講座）で学んだことがある講座に、続きからの入口を出す（成長の打ち手 2026-12-15）
// 講座の一覧は my/index.html の window.FIELD_COURSES（scripts/build.py が scripts/fields.py から作る）。記録は学習画面と同じキー
function fieldPanel(){
  const box = $("#d-fields"), FC = window.FIELD_COURSES || [];
  if (!box || !FC.length) return;
  const rows = FC.map(fc => {
    const last = DB.get(`sdb-cert-${fc.id}-last`, null); if (!last) return "";
    const ch = fc.chapters.find(x => x.id === last.id) || fc.chapters[0]; if (!ch) return "";
    const sum = DB.get(`sdb-cert-${fc.id}-summary`, {});
    const avg = Math.round(fc.chapters.reduce((a, x) => a + ((sum[x.id] || {}).pct || 0), 0) / fc.chapters.length);
    return `<li style="display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--line,#e3e8ee)">
      <div style="min-width:0"><small style="color:var(--muted)">${fc.field === "分野をまたぐ" ? "分野をまたぐ講座" : esc(fc.field) + "の講座"}</small><br><b>${esc(fc.title)}</b>
      <div class="rs" style="font-size:13.5px;color:var(--muted)">第${ch.no}章 ${esc(ch.title)}${last.title ? `　ステップ ${last.cur + 1}　${esc(last.title)}` : ""}（講座全体 ${avg}%）</div></div>
      <a class="btn line" href="${ROOT}learn/${fc.id}/">続きから</a></li>`;
  }).join("");
  if (!rows) return;
  box.innerHTML = `<div class="panel-h"><span>学んでいる分野の講座</span></div><ul style="list-style:none;margin:0;padding:0">${rows}</ul>`;
  box.hidden = false;
}
function pageTop(){
  const N = (window.NOTICES || []).slice(0, 3);
  const kindTag = k => k === "新着記事" ? "green" : k === "お知らせ" ? "gray" : "";
  $("#d-notice").innerHTML = `<ul class="notice-list">${N.map(n => `<li><span class="tag ${kindTag(n.kind)}">${esc(n.kind)}</span><a href="${ROOT + n.url}">${esc(n.title)}</a></li>`).join("")}</ul>
    <p style="margin:10px 0 0;font-size:13px"><a href="${ROOT}my/notice/">お知らせ一覧を開く ›</a></p>`;
  // 続きから
  const L = lastOpen(), c = L && CHS.find(x => x.id === L.id);
  const orbit = '<svg class="orbit" viewBox="0 0 300 300" fill="none" aria-hidden="true"><ellipse cx="150" cy="150" rx="140" ry="60" transform="rotate(-18 150 150)" stroke="#59a5e0" stroke-dasharray="2 6"/><ellipse cx="150" cy="150" rx="96" ry="40" transform="rotate(-18 150 150)" stroke="#59a5e0"/><circle cx="262" cy="112" r="5" fill="#e0a21b"/></svg>';
  if (c) { const p = chProg(c);
    $("#d-resume").innerHTML = `<div class="resume">${orbit}<div><small>続きから</small><b>第${c.no}章 ${esc(c.title)}${lockTag(c)}</b><div class="rs">${L.title ? `ステップ ${L.cur + 1}　${esc(L.title)}` : ""}</div>
      <div class="bar"><i style="width:${p.pct}%"></i></div><div class="rs" style="margin-top:4px">${p.n} / ${p.total} ステップ（${p.pct}%）</div></div>
      <a class="btn gold big" href="${learn(c.id)}">${p.pct === 100 ? "復習する" : "続きを学ぶ"}</a></div>`;
  } else if (quizRec()) {
    // 10問力試しを終えて、まだ章を開いていない人（力試し → 無料の登録 → この画面、が多い）。「まず10問で」を出し直さず、結果ですすめた章へ（成長の打ち手 2026-12-16）
    const qz = quizRec(), free = CHS.find(x => !x.paid && x.kind !== "exam"), r = CHS.find(x => x.id === qz.rec);
    const go = r || free;
    const why = r ? `10問力試し（${qz.n} / ${qz.total} 問）で間違えた問題の章です。` : `10問力試し（${qz.n} / ${qz.total} 問）を終えました。${free ? `無料の第${free.no}章から順に進めます。` : ""}`;
    const freeLink = r && r.paid && free ? `<span class="lock-note">　会員の章です。<a style="color:inherit;text-decoration:underline" href="${learn(free.id)}">無料の第${free.no}章から始める ›</a></span>` : "";
    $("#d-resume").innerHTML = go ? `<div class="resume">${orbit}<div><small>次の一歩</small><b>第${go.no}章 ${esc(go.title)}${lockTag(go)}</b><div class="rs">${why}${freeLink}</div></div>
      <a class="btn gold big" href="${learn(go.id)}">第${go.no}章を学ぶ</a></div>` : "";
  } else {
    $("#d-resume").innerHTML = `<div class="resume">${orbit}<div><small>はじめの一歩</small><b>まず10問で、今の力を確かめる</b><div class="rs">6科目から10問・約5分。結果から、どの章から始めるとよいかが分かります。</div></div>
      <a class="btn gold big" href="${ROOT}learn/#quiz">10問力試しを始める</a></div>`;
  }
  { const t = $("#d-resume .resume > div"); if (t) t.insertAdjacentHTML("beforeend", audioBadge(true)); }
  fieldPanel();
  // まだ章を開いていない人には、お知らせより先に「はじめの一歩」（10問を終えた人は「次の一歩」）を出す（成長の打ち手 2026-12-13・12-16）
  if (!c) { const r = $("#d-resume"), n = $("#d-notice"); if (r && n && n.parentNode === r.parentNode) n.parentNode.insertBefore(r, n); }
  // ログインした人に、「最初の1週間の進め方」などのメールを受け取れることを知らせる（成長の打ち手 2026-12-13）
  // 受け取りの選択は「記録と設定」だけで、初めは受け取らない。知らないまま、だれにも届いていなかった。選ぶのは記録と設定の画面のまま
  (async function(){
    if (DB.get("sdb-mailask-v1", null)) return;
    try {
      const AU = window.S2D && S2D.auth; if (!AU) return;
      await AU.ready; if (!AU.user) return;
      const sb = await AU.client(); const {data} = await sb.from("profiles").select("marketing_ok").eq("id", AU.user.id).maybeSingle();
      if (!data || data.marketing_ok || $("#d-mailask")) return;
    } catch(e) { return; }
    const box = document.createElement("section"); box.className = "panel"; box.id = "d-mailask"; box.style.marginTop = "14px";
    box.innerHTML = `<div class="panel-h"><span>進め方を、メールでも受け取れます</span></div>
      <p style="margin:0 0 10px">「最初の1週間の進め方」と、始めて数日たったころの「5分だけ、続きから」などを、多くて月2通お送りします。講座の続きや料金のご案内（友だちの紹介など）が入ることもあります。いつでも止められます。いまは<b>受け取らない</b>設定です。</p>
      <div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn line" href="${ROOT}my/settings/#mail">記録と設定で選ぶ</a><button type="button" class="btn ghost" id="ma-no">今は受け取らない</button></div>`;
    const at = $("#d-resume"); if (!at) return; at.parentNode.insertBefore(box, at.nextSibling);
    $("#ma-no").addEventListener("click", () => { DB.set("sdb-mailask-v1", {skip: today()}); box.remove(); });
    box.querySelector("a").addEventListener("click", () => DB.set("sdb-mailask-v1", {go: today()}));
  })();
  // 1問アンケート（学び始めて7日以上・3日以上学んだ人に1回だけ。名前もメールも送らない）
  (function(){
    const v0 = focus(), ds = Object.keys(v0.days).sort(), done = DB.get("sdb-survey-v1", null);
    if (done || ds.length < 3 || (Date.now() - new Date(ds[0]).getTime()) < 7 * 864e5) return;
    const box = document.createElement("section"); box.className = "panel"; box.id = "d-survey"; box.style.marginTop = "14px";
    box.innerHTML = `<div class="panel-h"><span>1問だけ教えてください</span></div><p style="margin:0 0 10px">この講座の満足度は、5段階でどのくらいですか？（名前やメールアドレスは送りません）</p>
      <div class="row" style="gap:8px;flex-wrap:wrap">${[1,2,3,4,5].map(n => `<button class="btn line" data-sv="${n}" type="button">${n}${n === 1 ? "（不満）" : n === 5 ? "（満足）" : ""}</button>`).join("")}</div>
      <textarea id="sv-c" maxlength="500" placeholder="よければ、理由や直してほしいところ（任意）" style="width:100%;margin-top:10px;min-height:60px"></textarea>
      <p style="margin:8px 0 0;font-size:12.5px;color:var(--muted)"><a href="#" id="sv-no">答えない</a></p>`;
    const at = $("#d-resume"); at.parentNode.insertBefore(box, at.nextSibling);
    $("#sv-no").addEventListener("click", e => { e.preventDefault(); DB.set("sdb-survey-v1", {skip: today()}); box.remove(); });
    box.querySelectorAll("[data-sv]").forEach(b => b.addEventListener("click", () => {
      const score = +b.dataset.sv, comment = ($("#sv-c").value || "").trim().slice(0, 500) || null;
      fetch("https://zwzmcagvyjtxgtvegcxn.supabase.co/rest/v1/survey", {method: "POST",
        headers: {apikey: "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8", "Content-Type": "application/json", Prefer: "return=minimal"},
        body: JSON.stringify({kind: "day7", score, comment})})
      .then(r => { if (!r.ok) throw 0; DB.set("sdb-survey-v1", {score, at: today()}); box.innerHTML = `<p style="margin:0">ありがとうございます。講座の改善に使います。</p>`; })
      .catch(() => toast("送れませんでした。時間をおいてもう一度お試しください"));
    }));
  })();
  // 受験のあとの1問（受験日を入れた人に、翌日から60日のあいだ1回だけ。名前もメールも送らない）
  (function(){
    const plan = DB.get("sdb-plan-v1", {}), done = DB.get("sdb-survey-exam-v1", null);
    if (!plan.exam || document.getElementById("d-survey")) return;
    const after = Math.floor((daysAgo(0) - new Date(plan.exam + "T00:00:00")) / 864e5);
    if (after < 1 || after > 60) return;
    if (done && (done.exam === plan.exam && !done.later)) return;
    if (done && done.later && (Date.now() - new Date(done.later).getTime()) < 14 * 864e5) return;
    const box = document.createElement("section"); box.className = "panel"; box.id = "d-survey"; box.style.marginTop = "14px";
    box.innerHTML = `<div class="panel-h"><span>受験おつかれさまでした</span></div><p style="margin:0 0 10px">結果はいかがでしたか？（名前やメールアドレスは送りません）</p>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn line" data-r="pass" type="button">合格した</button><button class="btn line" data-r="fail" type="button">合格できなかった</button><button class="btn line" data-r="later" type="button">まだ分からない</button></div>`;
    const at = $("#d-resume"); at.parentNode.insertBefore(box, at.nextSibling);
    box.querySelectorAll("[data-r]").forEach(b => b.addEventListener("click", () => {
      const kind = b.dataset.r;
      if (kind === "later") { DB.set("sdb-survey-exam-v1", {exam: plan.exam, later: today()}); box.remove(); return; }
      box.innerHTML = `<div class="panel-h"><span>${kind === "pass" ? "合格おめでとうございます" : "教えてくださり、ありがとうございます"}</span></div><p style="margin:0 0 10px">この講座は、受験の役に立ちましたか？ 5段階で教えてください。</p>
        <div class="row" style="gap:8px;flex-wrap:wrap">${[1,2,3,4,5].map(n => `<button class="btn line" data-sv="${n}" type="button">${n}${n === 1 ? "（立たなかった）" : n === 5 ? "（とても役立った）" : ""}</button>`).join("")}</div>
        <textarea id="sv-c" maxlength="500" placeholder="${kind === "pass" ? "よければ、役に立ったところ（任意）" : "よければ、足りなかったところ（任意）"}" style="width:100%;margin-top:10px;min-height:60px"></textarea>`;
      box.querySelectorAll("[data-sv]").forEach(x => x.addEventListener("click", () => {
        const score = +x.dataset.sv, comment = ($("#sv-c").value || "").trim().slice(0, 500) || null;
        fetch("https://zwzmcagvyjtxgtvegcxn.supabase.co/rest/v1/survey", {method: "POST",
          headers: {apikey: "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8", "Content-Type": "application/json", Prefer: "return=minimal"},
          body: JSON.stringify({kind, score, comment})})
        .then(r => { if (!r.ok) throw 0; DB.set("sdb-survey-exam-v1", {exam: plan.exam, kind, score, at: today()}); box.innerHTML = `<p style="margin:0">ありがとうございます。講座の改善に使います。</p>`;
          if (kind === "pass" && score >= 4) voiceForm(box, score); })
        .catch(() => toast("送れませんでした。時間をおいてもう一度お試しください"));
      }));
    }));
  })();
  // 合格のあとの追跡（北極星：社内で衛星データの企画を通した合格者の数）。合格から3・6・12か月のころに1回ずつ、1問だけ聞く
  // 合格の日は、受験のあとの1問で「合格した」と答えた日と、独自資格の合格証の発行日。名前もメールも送らない
  (async function(){
    if (document.getElementById("d-survey")) return;
    const dates = [];
    const ex = DB.get("sdb-survey-exam-v1", null);
    if (ex && ex.kind === "pass" && ex.at) dates.push(ex.at);
    try {
      const AU = window.S2D && S2D.auth;
      if (AU) await AU.ready;
      if (AU && AU.user) { const sb = await AU.client(); const {data} = await sb.from("certificates").select("issued_on").eq("revoked", false); (data || []).forEach(x => dates.push(x.issued_on)); }
    } catch(e) {}
    if (!dates.length) return;
    const first = dates.sort()[0], since = Math.floor((Date.now() - new Date(first + "T00:00:00").getTime()) / 864e5);
    const stage = since >= 365 ? 12 : since >= 180 ? 6 : since >= 90 ? 3 : 0;
    const rec = DB.get("sdb-followup-v1", {});
    if (!stage || rec["f" + stage] || document.getElementById("d-survey")) return;
    const box = document.createElement("section"); box.className = "panel"; box.id = "d-survey"; box.style.marginTop = "14px";
    const opts = [[1, "通した"], [2, "出したが、まだ通っていない"], [3, "まだ出していない"], [4, "仕事では使っていない"]];
    box.innerHTML = `<div class="panel-h"><span>合格から${stage}か月、1問だけ教えてください</span></div><p style="margin:0 0 10px">この${stage}か月で、社内で衛星データを使う企画（稟議、予算の要求、試しの導入など）を通しましたか？（名前やメールアドレスは送りません）</p>
      <div class="row" style="gap:8px;flex-wrap:wrap">${opts.map(o => `<button class="btn line" data-fu="${o[0]}" type="button">${o[1]}</button>`).join("")}</div>
      <textarea id="fu-c" maxlength="500" placeholder="よければ、どんな企画か・つまずいた所（任意。会社名は書かないでください）" style="width:100%;margin-top:10px;min-height:60px"></textarea>
      <p style="margin:8px 0 0;font-size:12.5px;color:var(--muted)"><a href="#" id="fu-no">答えない</a></p>`;
    const at = $("#d-resume"); at.parentNode.insertBefore(box, at.nextSibling);
    const mark = v => { rec["f" + stage] = v; DB.set("sdb-followup-v1", rec); };
    $("#fu-no").addEventListener("click", e => { e.preventDefault(); mark({skip: today()}); box.remove(); });
    box.querySelectorAll("[data-fu]").forEach(b => b.addEventListener("click", () => {
      const score = +b.dataset.fu, comment = ($("#fu-c").value || "").trim().slice(0, 500) || null;
      fetch("https://zwzmcagvyjtxgtvegcxn.supabase.co/rest/v1/survey", {method: "POST",
        headers: {apikey: "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8", "Content-Type": "application/json", Prefer: "return=minimal"},
        body: JSON.stringify({kind: "f" + stage, score, comment, page: "my/"})})
      .then(r => { if (!r.ok) throw 0; mark({score, at: today()}); box.innerHTML = `<p style="margin:0">ありがとうございます。${score === 1 ? "企画が通ったとのこと、おめでとうございます。" : ""}講座と教材の改善に使います。</p>`; })
      .catch(() => toast("送れませんでした。時間をおいてもう一度お試しください"));
    }));
  })();
  // 合格した人の声（載せてよいと選んだ人だけ。メールアドレスは送らない）
  function voiceForm(box, score){
    box.innerHTML = `<div class="panel-h"><span>合格の体験を、これから受ける人に</span></div>
      <p style="margin:0 0 10px">よければ、合格までの勉強のしかたや、この講座の使い方を教えてください。これから受ける人のために、サイトやSNSで紹介させていただくことがあります。</p>
      <div class="row" style="gap:8px;flex-wrap:wrap"><input id="vo-n" maxlength="20" placeholder="呼び名（たとえば Tさん。空なら「受講者」）" style="flex:1;min-width:160px"><input id="vo-r" maxlength="30" placeholder="お仕事など（任意。たとえば建設コンサル）" style="flex:1;min-width:160px"></div>
      <textarea id="vo-b" maxlength="400" placeholder="20〜400字。たとえば、通勤中に1日3ステップ、試験の2週間前から模擬試験を3回…" style="width:100%;margin-top:8px;min-height:90px"></textarea>
      <label style="display:flex;gap:8px;align-items:flex-start;font-size:13.5px;margin-top:8px"><input type="checkbox" id="vo-ok"><span>この文と呼び名を、サイト・X・noteで紹介してよい（文の長さや表記を整えることがあります。載せたあとでも、お問い合わせから取り下げられます）</span></label>
      <div class="row" style="gap:8px;margin-top:10px"><button class="btn gold" id="vo-send" type="button">送る</button><button class="btn line" id="vo-no" type="button">今はやめておく</button></div>`;
    $("#vo-no").onclick = () => box.remove();
    $("#vo-send").onclick = () => {
      const body = ($("#vo-b").value || "").trim(), ok = $("#vo-ok").checked;
      if (body.length < 20) return toast("20字以上で書いてください");
      if (!ok) return toast("紹介してよい場合は、チェックを入れてください");
      $("#vo-send").disabled = true;
      fetch("https://zwzmcagvyjtxgtvegcxn.supabase.co/rest/v1/voices", {method: "POST",
        headers: {apikey: "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8", "Content-Type": "application/json", Prefer: "return=minimal"},
        body: JSON.stringify({name: ($("#vo-n").value || "").trim().slice(0, 20) || null, role: ($("#vo-r").value || "").trim().slice(0, 30) || null, body: body.slice(0, 400), score, consent: true})})
      .then(r => { if (!r.ok) throw 0; DB.set("sdb-voice-v1", {at: today()}); box.innerHTML = `<p style="margin:0">ありがとうございます。これから受ける人の励みになります。</p>`; })
      .catch(() => { $("#vo-send").disabled = false; toast("送れませんでした。時間をおいてもう一度お試しください"); });
    };
  }
  // 7日間
  const v = focus(), days = [6,5,4,3,2,1,0].map(i => { const d = daysAgo(i), r = v.days[dkey(d)] || {}; return {d, s:r.steps || 0, a:r.answers || 0, now:i === 0}; });
  const wk = days.reduce((a, x) => a + x.s, 0), goal = v.goal * 7, mx = Math.max(1, ...days.map(x => x.s + x.a / 3));
  $("#d-week").innerHTML = `<div class="panel-h"><span>学習レポート 7日間</span><a href="${ROOT}my/summary/">くわしく見る ›</a></div>
    <div class="week"><div class="ring" style="--p:${Math.min(100, Math.round(wk / goal * 100))}"><div><b class="num">${wk}</b><span>ステップ<br>目標 ${goal}</span></div></div>
    <div><div class="bars">${days.map(x => { const h = Math.round((x.s + x.a / 3) / mx * 100); return `<div class="b ${x.now ? "now" : ""}" title="${x.d.getMonth() + 1}/${x.d.getDate()}　${x.s}ステップ・${x.a}問"><span>${x.s || ""}</span><i class="${x.s + x.a ? "" : "z"}" style="height:${Math.max(2, h)}%"></i><em>${"日月火水木金土"[x.d.getDay()]}</em></div>`; }).join("")}</div>
    <p style="margin:6px 0 0;font-size:13px;color:var(--muted)">連続 <b style="color:var(--ink)">${streak(v)}日</b>　今日 <b style="color:var(--ink)">${(v.days[today()] || {}).steps || 0}</b> / ${v.goal} ステップ　<a href="${ROOT}my/settings/">目標を変える</a></p></div></div>`;
  // おすすめチャレンジ
  const ch = challenges().filter(x => !x.got).slice(0, 2);
  $("#d-chal").innerHTML = `<div class="panel-h"><span>おすすめチャレンジ</span><a href="${ROOT}my/challenge/">全てのチャレンジ ›</a></div>
    ${ch.length ? `<div style="display:grid;gap:8px">${ch.map(chalHTML).join("")}</div>` : `<p class="empty">すべてのチャレンジを達成しました。</p>`}`;
  // 学習ツール
  const tools = [["review", "問題復習", ROOT + "my/review/", true], ["search", "用語検索", ROOT + "my/search/"], ["chart", "学習レポート", ROOT + "my/summary/"],
    ["note", "マイノート", ROOT + "my/note/"], ["sticky", "メモ", ROOT + "my/sticky/"], ["quiz", "10問力試し", ROOT + "learn/#quiz"],
    ["diag", "弱点診断", ROOT + "learn/#diag"], ["cards", "暗記カード", ROOT + "learn/#cards"], ["rfp", "衛星データの要件を相談", ROOT + "business/rfp/"]];
  $("#d-tools").innerHTML = tools.map(([i, t, u, hot]) => `<a class="tile" href="${u}">${hot ? '<span class="hot">人気</span>' : ""}<span class="ic">${ico(i)}</span>${t}</a>`).join("");
  // 試験情報
  const mk = mocks();
  $("#d-exam").innerHTML = `<div class="panel-h"><span>試験情報</span></div><dl class="kv"><dt>試験</dt><dd>サテライトデータビジネス検定</dd><dt>範囲</dt><dd>シラバス 6科目（2026年1月20日版）</dd>
    <dt>模擬試験</dt><dd>${EXAM.mocks.map((m, i) => { const r = mk[m.id]; return `第${i + 1}回 ${r ? `${r.n} / ${r.total}` : "未受験"}`; }).join("　")}</dd></dl>
    ${(() => { const p = pace(); return p ? `<p style="margin:10px 0 0;font-size:13.5px">${paceText(p)}</p>` : `<p style="margin:10px 0 0;font-size:13px;color:var(--muted)"><a href="${ROOT}my/settings/#pace">読み終えたい日を決める</a>と、1日に進める数の目安が出ます。</p>`; })()}
    <p style="margin:12px 0 0;font-size:13px"><a href="${ROOT}exam/">試験情報を見る ›</a>　<a href="https://sdba-kentei.studio.site/" target="_blank" rel="noopener">公式サイト ›</a></p>`;
  // お役立ち情報
  const A = (window.ARTICLES || []).slice(0, 4);
  $("#d-articles").innerHTML = `<div class="panel-h"><span>お役立ち情報</span><a href="${ROOT}articles/">特集記事 ›</a></div>
    ${A.length ? `<ul class="mini-list">${A.map(a => `<li><a href="${ROOT + a.u}">${a.img ? `<img src="${ROOT + a.img}" alt="" loading="lazy">` : "<span></span>"}<span><small>${esc(a.k)}　${fmtDate(a.d)}</small>${esc(a.t.length > 46 ? a.t.slice(0, 46) + "…" : a.t)}</span></a></li>`).join("")}</ul>` : `<p class="empty">記事はまだありません。</p>`}`;
}

// ---------------------------------------------------------------- 学習フロー
function pageFlow(){
  const plan = DB.get("sdb-plan-v1", {});
  const progs = CHS.map(c => ({c, ...chProg(c)}));
  const left = progs.reduce((a, p) => a + (p.total - p.n), 0), total = progs.reduce((a, p) => a + p.total, 0);
  const mk = mocks(), qz = quizRec();
  function renderPlan(){
    const ex = plan.exam ? new Date(plan.exam + "T12:00:00") : null;
    const days = ex ? Math.ceil((ex - daysAgo(0)) / 864e5) : null;
    const per = days && days > 0 ? Math.ceil(left / days) : null;
    $("#f-plan").innerHTML = `<div class="panel-h"><span>学習の計画</span></div><div class="plan">
      <div><label for="exam-day">受験する日</label><br><input type="date" id="exam-day" value="${esc(plan.exam || "")}"></div>
      <div class="pv"><div><b class="num">${total - left} / ${total}</b><span>終えたステップ</span></div>
      <div><b class="num">${days == null ? "—" : days > 0 ? days + "日" : "当日・過ぎました"}</b><span>受験日まで</span></div>
      <div><b class="num">${per == null ? "—" : per + "ステップ"}</b><span>1日あたりの目安</span></div></div></div>
      <div style="margin-top:12px">${bar((total - left) / total * 100, "ok")}</div>
      <p style="margin:8px 0 0;font-size:12.5px;color:var(--muted)">受験日は、検定の公式サイトで確かめた日を入れてください。目安は、残りのステップを日数で割ったものです（章末テストも1ステップとして数えます）。</p>`;
    $("#exam-day").onchange = e => { plan.exam = e.target.value; DB.set("sdb-plan-v1", plan); renderPlan(); };
  }
  renderPlan();
  // 並び：10問力試し → 科目ごとの章 → 模擬試験
  const items = [{kind:"quiz", done:!!qz}];
  O.subjects.forEach(s => { items.push({kind:"subj", s}); progs.filter(p => p.c.subject === s.no).forEach(p => items.push({kind:"ch", p, done:p.pct === 100})); });
  EXAM.mocks.forEach((m, i) => items.push({kind:"mock", m, i, done:!!mk[m.id]}));
  const now = items.find(x => x.kind !== "subj" && !x.done);
  const chev = ico("chev", "chev");
  $("#f-list").innerHTML = `<ol class="flow">${items.map(x => {
    if (x.kind === "subj") return `</ol><div class="subj">科目${x.s.no}　${esc(x.s.title)}</div><ol class="flow">`;
    const cls = (x.done ? "done " : "") + (x === now ? "now" : "");
    if (x.kind === "quiz") return `<li class="${cls}"><span class="node">✓</span><div class="fcard"><div class="fhead"><div class="ft"><small>はじめに</small><b>10問力試し</b><small>${qz ? `前回 ${qz.n} / ${qz.total} 問（${fmtDate(qz.at)}）` : "6科目から10問・約5分"}</small></div>
      <a class="btn small ${x === now ? "gold" : "line"}" href="${ROOT}learn/#quiz">${qz ? "もう一度" : "始める"}</a></div></div></li>`;
    if (x.kind === "mock") { const r = mk[x.m.id]; return `<li class="${cls}"><span class="node">${x.i + 1}</span><div class="fcard"><div class="fhead"><div class="ft"><small>総仕上げ</small><b>${esc(x.m.title)}${lockTag(EXAM)}</b><small>${r ? `前回 ${r.n} / ${r.total} 問（${fmtDate(r.at)}）` : `${x.m.count}問・${x.m.minutes}分`}</small></div>
      <a class="btn small ${x === now ? "gold" : "line"}" href="${ROOT}learn/#exam/${x.i + 1}">${r ? "もう一度" : "受ける"}</a></div></div></li>`; }
    const p = x.p, c = p.c, d = p.st.done || {};
    return `<li class="${cls}"><span class="node">${p.pct === 100 ? "✓" : c.no}</span><div class="fcard"><details ${x === now ? "open" : ""}><summary><div class="fhead"><div class="ft"><small>第${c.no}章　${p.n} / ${p.total} ステップ${p.last != null ? `　章末テスト 前回 ${p.last} / ${c.testCount}` : ""}</small><b>${esc(c.title)}${lockTag(c)}</b></div>
      ${bar(p.pct, p.pct === 100 ? "ok" : "")}<a class="btn small ${x === now ? "gold" : "line"}" href="${learn(c.id)}" onclick="event.stopPropagation()">${p.pct === 100 ? "復習" : p.n ? "続きから" : "始める"}</a>${chev}</div></summary>
      <ul class="slist">${c.steps.map((s, i) => `<li class="${d[s.id] ? "ok" : ""} ${s.kind === "test" ? "test" : ""}"><span class="sd">${d[s.id] ? "✓" : ""}</span><a href="${learn(c.id, s.kind === "test" ? "test" : s.id)}">${s.kind === "test" ? "章末テスト（" + c.testCount + "問）" : `${i + 1}. ${esc(s.title)}`}</a><em>${s.kind === "test" ? "テスト" : s.min ? "約" + s.min + "分" : ""}</em></li>`).join("")}</ul></details></div></li>`;
  }).join("")}</ol>`.replace(/<ol class="flow"><\/ol>/g, "");
}

// ---------------------------------------------------------------- コース
function pageCourse(){
  const tabs = [["text", "テキスト"], ["test", "問題集"], ["mock", "模擬試験"], ["more", "力試し・用語集"]];
  let cur = (location.hash || "#text").slice(1); if (!tabs.some(t => t[0] === cur)) cur = "text";
  function render(){
    const progs = CHS.map(c => ({c, ...chProg(c)})), mk = mocks(), qz = quizRec();
    let html = "";
    if (cur === "text") html = `<div class="ab-row"><p>本文を読んで、理解チェックに答えながら進めます。</p>${audioBadge(true)}</div><div class="scroll-x"><table class="tbl"><thead><tr><th>章</th><th>科目</th><th style="width:22%">進み具合</th><th class="r">読む目安</th><th></th></tr></thead><tbody>
      ${progs.map(p => `<tr><td><b>第${p.c.no}章</b>　${esc(p.c.title)}${lockTag(p.c)}${audioTag(p.c)}</td><td style="white-space:nowrap">科目${p.c.subject}</td><td>${bar(p.pct, p.pct === 100 ? "ok" : "")}<span style="font-size:12px;color:var(--muted)">${p.n} / ${p.total}</span></td>
        <td class="r num">約${p.c.steps.reduce((a, s) => a + s.min, 0)}分</td><td class="r"><a class="btn small ${p.n ? "line" : ""}" href="${learn(p.c.id)}">${p.pct === 100 ? "復習" : p.n ? "続きから" : "始める"}</a></td></tr>`).join("")}</tbody></table></div>`;
    if (cur === "test") html = `<p style="margin:0 0 12px;font-size:13.5px;color:var(--muted)">各章の章末テスト（章ごとの練習問題。4択・10問）だけを解きます。7割を目安にしてください。</p><div class="scroll-x"><table class="tbl"><thead><tr><th>章</th><th class="r">問題</th><th class="r">前回</th><th class="r">最高</th><th class="r">間違えたまま</th><th></th></tr></thead><tbody>
      ${progs.map(p => `<tr><td><b>第${p.c.no}章</b>　${esc(p.c.title)}${lockTag(p.c)}</td><td class="r num">${p.c.testCount}</td><td class="r num">${p.last != null ? p.last : "—"}</td><td class="r num">${p.best != null ? p.best : "—"}</td><td class="r num">${p.wrong || "—"}</td>
        <td class="r" style="white-space:nowrap"><a class="btn small" href="${learn(p.c.id, "test")}">解く</a> ${p.wrong ? `<a class="btn small line" href="${ROOT}my/review/?ch=${p.c.id}">復習</a>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
    if (cur === "mock") html = `<p style="margin:0 0 12px;font-size:13.5px;color:var(--muted)">本番の形式に合わせて作った予想問題を、4択で6科目から50問・60分で解きます。終わると、科目ごとの正答率と見直す章が出ます。</p>
      <div style="display:grid;gap:10px">${EXAM.mocks.map((m, i) => { const r = mk[m.id]; return `<div class="panel row between"><div><b>${esc(m.title)}${lockTag(EXAM)}</b><div style="font-size:13px;color:var(--muted)">${m.count}問・${m.minutes}分　${r ? `前回 ${r.n} / ${r.total} 問（${Math.round(r.n / r.total * 100)}%・${fmtDate(r.at)}）` : "未受験"}</div></div><a class="btn ${r ? "line" : "gold"}" href="${ROOT}learn/#exam/${i + 1}">${r ? "もう一度解く" : "受ける"}</a></div>`; }).join("")}</div>`;
    if (cur === "more") html = `<div style="display:grid;gap:10px"><div class="panel row between"><div><b>10問力試し</b><div style="font-size:13px;color:var(--muted)">6科目から10問・約5分。${qz ? `前回 ${qz.n} / ${qz.total} 問（${fmtDate(qz.at)}）` : "どの章から始めるとよいかが分かります"}</div></div><a class="btn" href="${ROOT}learn/#quiz">${qz ? "もう一度" : "始める"}</a></div>
      <div class="panel row between"><div><b>弱点診断（詳細版）</b><div style="font-size:13px;color:var(--muted)">11章それぞれから約30問・10分。弱い章と、次に読む章・ステップが分かります</div></div><a class="btn line" href="${ROOT}learn/#diag">診断する</a></div>
      <div class="panel row between"><div><b>暗記カード</b><div style="font-size:13px;color:var(--muted)">用語集のキーワードを、覚えた度合いに合わせて出し直します（登録者向け・無料）</div></div><a class="btn line" href="${ROOT}learn/#cards">開く</a></div>
      <div class="panel row between"><div><b>用語集（${O.glossary.length}語）</b><div style="font-size:13px;color:var(--muted)">シラバスのキーワードを一言で説明します</div></div><a class="btn line" href="${ROOT}learn/#glossary">開く</a></div>
      <div class="panel row between"><div><b>用語検索</b><div style="font-size:13px;color:var(--muted)">用語集と本文の見出しから探します</div></div><a class="btn line" href="${ROOT}my/search/">探す</a></div></div>`;
    $("#c-body").innerHTML = `<section class="panel"><nav class="tabs" style="margin:-6px 0 16px" aria-label="コース">${tabs.map(([k, t]) => `<button type="button" data-k="${k}" aria-selected="${k === cur}">${t}</button>`).join("")}</nav>${html}</section>`;
    $$("#c-body .tabs button").forEach(b => b.onclick = () => { cur = b.dataset.k; history.replaceState(null, "", "#" + cur); render(); });
  }
  render();
}

// ---------------------------------------------------------------- 学習レポート
function pageSummary(){
  let cur = "subject";
  function render(){
    const v = focus(), progs = CHS.map(c => ({c, ...chProg(c)})), mk = mocks(), qz = quizRec();
    const days30 = [...Array(30)].map((_, i) => daysAgo(29 - i)).map(d => ({d, ...(v.days[dkey(d)] || {steps:0, answers:0})}));
    const active30 = days30.filter(x => x.steps + x.answers > 0).length;
    const stepsDone = progs.reduce((a, p) => a + p.n, 0), ans = Object.values(v.days).reduce((a, x) => a + (x.answers || 0), 0);
    const mins = progs.reduce((a, p) => a + p.mins, 0);
    const stats = `<div class="stats"><div><b class="num">${streak(v)}<small>日</small></b><span>連続（最長 ${maxStreak(v)}日）</span></div><div><b class="num">${active30}<small>日</small></b><span>直近30日に学んだ日</span></div>
      <div><b class="num">${stepsDone}<small>/ ${progs.reduce((a, p) => a + p.total, 0)}</small></b><span>終えたステップ</span></div><div><b class="num">${ans}<small>回</small></b><span>問題に答えた回数</span></div>
      <div><b class="num">${Math.floor(mins / 60)}<small>時間</small>${mins % 60}<small>分</small></b><span>学習量の目安</span></div></div>`;
    const tabs = [["subject", "科目別"], ["chapter", "章別"], ["day", "日別"], ["mock", "模擬試験・力試し"]];
    let body = "";
    if (cur === "subject") body = `<div class="scroll-x"><table class="tbl"><thead><tr><th>科目</th><th style="width:30%">ステップの進み具合</th><th class="r">章末テストの正答率（前回）</th></tr></thead><tbody>${O.subjects.map(s => {
      const ps = progs.filter(p => p.c.subject === s.no), n = ps.reduce((a, p) => a + p.n, 0), t = ps.reduce((a, p) => a + p.total, 0);
      const tk = ps.filter(p => p.last != null), rate = tk.length ? Math.round(tk.reduce((a, p) => a + p.last / p.c.testCount, 0) / tk.length * 100) : null;
      return `<tr><td><b>科目${s.no}</b>　${esc(s.title)}<div style="font-size:12px;color:var(--muted)">${ps.map(p => "第" + p.c.no + "章").join("・")}</div></td><td>${bar(n / t * 100, n === t ? "ok" : "")}<span style="font-size:12px;color:var(--muted)">${n} / ${t}</span></td>
        <td class="r">${rate == null ? "—" : `<b class="num" style="color:${rate >= 70 ? "var(--ok)" : "var(--ink)"}">${rate}%</b>`}</td></tr>`; }).join("")}</tbody></table></div>`;
    if (cur === "chapter") body = `<div class="scroll-x"><table class="tbl"><thead><tr><th>章</th><th style="width:24%">進み具合</th><th class="r">章末テスト 前回</th><th class="r">最高</th><th class="r">間違えたまま</th><th class="r">学習量の目安</th></tr></thead><tbody>${progs.map(p => `<tr><td><b>第${p.c.no}章</b>　${esc(p.c.title)}${lockTag(p.c)}</td><td>${bar(p.pct, p.pct === 100 ? "ok" : "")}<span style="font-size:12px;color:var(--muted)">${p.pct}%</span></td>
      <td class="r num">${p.last != null ? `${p.last} / ${p.c.testCount}` : "—"}</td><td class="r num">${p.best != null ? p.best : "—"}</td><td class="r num">${p.wrong || "—"}</td><td class="r num">${p.mins}分</td></tr>`).join("")}</tbody></table></div>`;
    if (cur === "day") { const mx = Math.max(1, ...days30.map(x => x.steps + x.answers / 3));
      body = `<div class="bars" style="grid-template-columns:repeat(30,minmax(0,1fr));gap:3px;height:170px">${days30.map((x, i) => `<div class="b ${i === 29 ? "now" : ""}" title="${x.d.getMonth() + 1}/${x.d.getDate()}　${x.steps}ステップ・${x.answers}問"><i class="${x.steps + x.answers ? "" : "z"}" style="width:80%;height:${Math.max(2, Math.round((x.steps + x.answers / 3) / mx * 100))}%"></i>${i % 5 === 4 || i === 29 ? `<em>${x.d.getMonth() + 1}/${x.d.getDate()}</em>` : ""}</div>`).join("")}</div>
        <p style="font-size:12px;color:var(--muted);margin:4px 0 14px">棒の高さは、終えたステップの数と、答えた問題の数（3問を1ステップとして）を足したものです。</p>
        <div class="scroll-x"><table class="tbl"><thead><tr><th>日付</th><th class="r">終えたステップ</th><th class="r">答えた問題</th></tr></thead><tbody>${days30.filter(x => x.steps + x.answers).reverse().map(x => `<tr><td>${x.d.getMonth() + 1}月${x.d.getDate()}日（${"日月火水木金土"[x.d.getDay()]}）</td><td class="r num">${x.steps}</td><td class="r num">${x.answers}</td></tr>`).join("") || `<tr><td colspan="3"><p class="empty" style="margin:0">直近30日の記録はまだありません。</p></td></tr>`}</tbody></table></div>`; }
    if (cur === "mock") body = `<div class="scroll-x"><table class="tbl"><thead><tr><th>回</th><th class="r">正解</th><th class="r">正答率</th><th class="r">かかった時間</th><th class="r">受けた日</th></tr></thead><tbody>${EXAM.mocks.map(m => { const r = mk[m.id];
      return `<tr><td>${esc(m.title)}</td>${r ? `<td class="r num">${r.n} / ${r.total}</td><td class="r num"><b style="color:${r.n / r.total >= .7 ? "var(--ok)" : "var(--ink)"}">${Math.round(r.n / r.total * 100)}%</b></td><td class="r num">${r.sec != null ? Math.floor(r.sec / 60) + "分" + (r.sec % 60) + "秒" : "—"}</td><td class="r">${fmtDate(r.at)}</td>` : `<td class="r" colspan="4" style="color:var(--muted)">未受験</td>`}</tr>`; }).join("")}
      <tr><td>10問力試し</td>${qz ? `<td class="r num">${qz.n} / ${qz.total}</td><td class="r num">${Math.round(qz.n / qz.total * 100)}%</td><td class="r">—</td><td class="r">${fmtDate(qz.at)}</td>` : `<td class="r" colspan="4" style="color:var(--muted)">未受験</td>`}</tr></tbody></table></div>
      <p style="font-size:12.5px;color:var(--muted)">模擬試験は、回ごとに最後に受けた結果を残しています。</p>`;
    $("#s-body").innerHTML = `<section class="panel"><h2>学習レポート</h2>${stats}<p style="font-size:12px;color:var(--muted);margin:10px 0 0">学習時間は測っていません。「学習量の目安」は、終えたステップの読む目安の合計です。</p></section>
      <section class="panel"><nav class="tabs" style="margin:-6px 0 16px" aria-label="レポートの種類">${tabs.map(([k, t]) => `<button type="button" data-k="${k}" aria-selected="${k === cur}">${t}</button>`).join("")}</nav>${body}</section>`;
    $$("#s-body .tabs button").forEach(b => b.onclick = () => { cur = b.dataset.k; render(); });
  }
  render();
}

// ---------------------------------------------------------------- 問題復習
function loadChapters(withMocks){
  const CH = {}, MK = {};
  window.SDB = window.SDB || {S: n => `<span class="src">[${n}]</span>`, esc, $, registerChapter: c => { CH[c.id] = c; }, registerMock: m => { MK[m.id] = m; }};
  // 無料の章はサイトから、会員の章と模擬試験は会員のときだけ Supabase から読む。読めないものは飛ばす
  const A = window.S2D.auth;
  const script = f => new Promise(ok => { const s = document.createElement("script"); s.src = f; s.onload = ok; s.onerror = ok; document.head.appendChild(s); });
  const paid = name => A.loadPaid(name).then(b => { (new Function(b))(); }).catch(() => {});
  return (A ? A.ready : Promise.resolve()).then(() => {
    const isM = !!(A && A.member);
    const jobs = CHS.map(c => c.paid ? (isM ? paid(c.id) : null) : script(ROOT + "course/chapters/" + c.id + ".js"))
      .concat(withMocks ? EXAM.mocks.map(m => EXAM.paid ? (isM ? paid(m.id) : null) : script(ROOT + "course/mock/" + m.id + ".js")) : []);
    return Promise.all(jobs.filter(Boolean)).then(() => ({CH, MK, member: isM}));
  });
}
function pageReview(){
  $("#r-body").innerHTML = `<section class="panel"><p class="empty">問題を読み込んでいます…</p></section>`;
  loadChapters(true).then(({CH, MK, member}) => {
    // 問題の一覧（理解チェック・章末テスト・模擬試験）
    const bank = [];
    CHS.forEach(meta => { const c = CH[meta.id]; if (!c) return; const s0 = chState(meta);
      c.steps.forEach(s => (s.checks || (s.check ? [s.check] : [])).forEach((q, k) => { const qid = k === 0 ? s.id : `${s.id}-${k + 1}`; const a = (s0.ans || {})[qid];
        bank.push({key:`${c.id}|c|${qid}`, ch:c.id, src:"理解チェック", where:s.title, q, base: a === undefined ? null : !!(q.choices[a] || {}).ok}); }));
      c.test.forEach((q, i) => { const t = s0.test || {}, a = (t.picks || {})[i]; const inWrong = (s0.wrong || []).includes(i);
        bank.push({key:`${c.id}|t|${i}`, ch:c.id, src:"章末テスト", where:"章末テスト 問" + (i + 1), q, base: inWrong ? false : a === undefined ? null : !!(q.choices[a] || {}).ok}); });
    });
    Object.values(MK).forEach(m => m.questions.forEach((q, i) => bank.push({key:`${m.id}|m|${i}`, ch:q.ch, src:"模擬試験", where:m.title + " 問" + (i + 1), q, base:null})));
    const R = reviewDB();
    const status = it => { const r = R.items[it.key]; const latest = r ? r.lastOk : it.base; const ever = (r && r.ok < r.n) || it.base === false; return {latest, ever, flag:!!R.flags[it.key]}; };
    const MODES = [["wrong", "間違えたまま", it => status(it).latest === false], ["ever", "一度でも間違えた", it => status(it).ever], ["flag", "印を付けた", it => status(it).flag],
      ["new", "まだ解いていない", it => status(it).latest == null], ["all", "すべて", () => true]];
    const pre = param("ch");
    const cfg = Object.assign({mode:"wrong", chs:CHS.map(c => c.id), srcs:["理解チェック", "章末テスト"], n:10, order:"random"}, DB.get("sdb-review-cfg", {}));
    if (pre && CHS.some(c => c.id === pre)) { cfg.chs = [pre]; cfg.mode = "wrong"; }
    const pick = () => { const f = MODES.find(m => m[0] === cfg.mode)[2]; return bank.filter(it => cfg.chs.includes(it.ch) && cfg.srcs.includes(it.src) && f(it)); };

    function setup(){
      const pool = pick();
      const hist = R.history.slice(-8).reverse();
      $("#r-body").innerHTML = `<section class="panel"><h2>問題復習</h2><p style="margin:-4px 0 16px;font-size:13.5px;color:var(--muted)">理解チェックと章末テストで間違えた問題を集めて、出し直します。答えた結果は次の復習に生かされます。${member ? "" : `<br>いまは第1〜2章の問題が対象です。第3〜11章と模擬試験の問題は、<a href="${ROOT}my/plan/">会員プラン</a>で加わります。`}</p>
        <div class="field"><span>出す問題</span><div class="seg" role="group">${MODES.map(([k, t, f]) => `<button type="button" data-mode="${k}" aria-pressed="${cfg.mode === k}">${t}（${bank.filter(it => cfg.chs.includes(it.ch) && cfg.srcs.includes(it.src) && f(it)).length}）</button>`).join("")}</div></div>
        <div class="field"><span>章 <button type="button" class="btn small ghost" id="r-all" style="margin-left:8px">全部</button> <button type="button" class="btn small ghost" id="r-none">外す</button></span><div class="checks">${CHS.map(c => `<label><input type="checkbox" data-ch="${c.id}" ${cfg.chs.includes(c.id) ? "checked" : ""}>第${c.no}章</label>`).join("")}</div></div>
        <div class="field"><span>問題の種類</span><div class="checks">${["理解チェック", "章末テスト", "模擬試験"].map(s => `<label><input type="checkbox" data-src="${s}" ${cfg.srcs.includes(s) ? "checked" : ""}>${s}</label>`).join("")}</div></div>
        <div class="row" style="gap:20px"><div class="field" style="margin:0"><span>問題数</span><div class="seg" role="group">${[5, 10, 20, 0].map(n => `<button type="button" data-n="${n}" aria-pressed="${cfg.n === n}">${n || "全部"}</button>`).join("")}</div></div>
          <div class="field" style="margin:0"><span>出す順</span><div class="seg" role="group">${[["random", "ランダム"], ["order", "章の順"]].map(([k, t]) => `<button type="button" data-order="${k}" aria-pressed="${cfg.order === k}">${t}</button>`).join("")}</div></div></div>
        <div class="row between" style="margin-top:18px;border-top:1px solid var(--line2);padding-top:14px"><span style="font-size:14px">対象 <b class="num">${pool.length}</b> 問${cfg.n && pool.length > cfg.n ? `から ${cfg.n} 問` : ""}</span><button type="button" class="btn gold big" id="r-go" ${pool.length ? "" : "disabled"}>問題復習を開始する</button></div>
        ${pool.length ? "" : `<p class="empty" style="margin-top:12px">${cfg.mode === "wrong" ? "間違えたままの問題はありません。学習画面で理解チェックや章末テストに答えると、間違えた問題がここに集まります。" : "条件に合う問題がありません。章や種類を変えてください。"}</p>`}</section>
        <section class="panel"><h2>問題復習の履歴</h2>${hist.length ? `<div class="scroll-x"><table class="tbl"><thead><tr><th>日時</th><th>出した問題</th><th class="r">正解</th></tr></thead><tbody>${hist.map(h => `<tr><td>${fmtDate(h.at)} ${String(h.at).slice(11, 16)}</td><td>${esc(h.label)}</td><td class="r num">${h.ok} / ${h.n}</td></tr>`).join("")}</tbody></table></div>` : `<p class="empty">まだ履歴はありません。</p>`}</section>`;
      const save = () => { DB.set("sdb-review-cfg", {mode:cfg.mode, srcs:cfg.srcs, n:cfg.n, order:cfg.order}); setup(); };
      $$("[data-mode]").forEach(b => b.onclick = () => { cfg.mode = b.dataset.mode; save(); });
      $$("[data-ch]").forEach(b => b.onchange = () => { cfg.chs = $$("[data-ch]").filter(x => x.checked).map(x => x.dataset.ch); setup(); });
      $$("[data-src]").forEach(b => b.onchange = () => { cfg.srcs = $$("[data-src]").filter(x => x.checked).map(x => x.dataset.src); save(); });
      $$("[data-n]").forEach(b => b.onclick = () => { cfg.n = +b.dataset.n; save(); });
      $$("[data-order]").forEach(b => b.onclick = () => { cfg.order = b.dataset.order; save(); });
      $("#r-all").onclick = () => { cfg.chs = CHS.map(c => c.id); setup(); };
      $("#r-none").onclick = () => { cfg.chs = []; setup(); };
      if ($("#r-go")) $("#r-go").onclick = () => { let list = pool.slice(); if (cfg.order === "random") list.sort(() => Math.random() - .5); if (cfg.n) list = list.slice(0, cfg.n); session(list, MODES.find(m => m[0] === cfg.mode)[1]); };
    }

    function session(list, label){
      const S = {list, at:0, picks:{}};
      const chOf = id => CHS.find(c => c.id === id) || {};
      function q(){
        const it = S.list[S.at], Q = it.q, a = S.picks[S.at], done = a !== undefined, right = done && Q.choices[a].ok, ci = Q.choices.findIndex(c => c.ok);
        const flag = !!R.flags[it.key], c = chOf(it.ch);
        $("#r-body").innerHTML = `<section class="panel"><div class="row between" style="margin-bottom:10px"><b>問題復習　${S.at + 1} / ${S.list.length}</b><button type="button" class="btn small ghost" id="r-quit">やめる</button></div>${bar(S.at / S.list.length * 100)}
          <div class="qbox" style="margin-top:14px"><div class="qh"><span class="tag ${it.src === "章末テスト" ? "gold" : it.src === "模擬試験" ? "gray" : ""}">${it.src}</span><span>第${c.no}章 ${esc(c.title || "")}</span>${Q.tag ? `<span class="tag line">${esc(Q.tag)}</span>` : ""}
            <button type="button" class="star" id="r-flag" aria-pressed="${flag}" style="margin-left:auto">${flag ? "★ 印あり" : "☆ あとで見直す"}</button></div>
          <p class="qt">${esc(Q.q)}</p><div class="chs">${Q.choices.map((ch, k) => `<button type="button" class="c ${done ? (ch.ok ? "ok" : k === a ? "ng" : "dim") : ""}" data-k="${k}" ${done ? "disabled" : ""}><span class="k">${KEYS[k]}</span><span>${esc(ch.t)}</span></button>`).join("")}</div>
          ${done ? `<div class="fb"><b class="${right ? "ok" : "ng"}">${right ? "正解です" : "不正解。正解は " + KEYS[ci]}</b><p>${esc(Q.choices[a].why || "")}</p>${right ? "" : `<p><b>${KEYS[ci]}　</b>${esc(Q.choices[ci].why || "")}</p>`}
            <p style="font-size:13px"><a href="${it.src === "模擬試験" ? learn(it.ch) : learn(it.ch, it.src === "章末テスト" ? "test" : it.key.split("|")[2].replace(/-\d+$/, ""))}" target="_blank" rel="noopener">本文で確かめる（第${c.no}章）↗</a></p></div>` : ""}</div>
          <div class="row end" style="margin-top:14px">${done ? `<button type="button" class="btn ${S.at === S.list.length - 1 ? "gold" : ""}" id="r-next">${S.at === S.list.length - 1 ? "結果を見る" : "次の問題 →"}</button>` : ""}</div></section>`;
        $$("#r-body .c").forEach(b => b.onclick = () => { const k = +b.dataset.k; S.picks[S.at] = k; const ok = !!Q.choices[k].ok;
          const r = R.items[it.key] = R.items[it.key] || {n:0, ok:0}; r.n++; if (ok) r.ok++; r.lastOk = ok; r.at = new Date().toISOString(); DB.set("sdb-review-v1", R); markAnswer(); q(); });
        $("#r-flag").onclick = () => { if (R.flags[it.key]) delete R.flags[it.key]; else R.flags[it.key] = 1; DB.set("sdb-review-v1", R); q(); };
        $("#r-quit").onclick = () => { if (Object.keys(S.picks).length) finish(); else setup(); };
        if ($("#r-next")) $("#r-next").onclick = () => { if (S.at === S.list.length - 1) finish(); else { S.at++; q(); window.scrollTo(0, 0); } };
      }
      function finish(){
        const rows = S.list.map((it, i) => ({it, a:S.picks[i], ok:S.picks[i] !== undefined && !!it.q.choices[S.picks[i]].ok})).filter(r => r.a !== undefined);
        const n = rows.filter(r => r.ok).length;
        R.history.push({at:new Date().toISOString(), label, n:rows.length, ok:n}); R.history = R.history.slice(-50); DB.set("sdb-review-v1", R);
        const wrong = rows.filter(r => !r.ok).map(r => r.it);
        $("#r-body").innerHTML = `<section class="panel"><h2>問題復習の結果</h2><div class="row" style="gap:24px;margin-bottom:12px"><div class="ring" style="--p:${rows.length ? Math.round(n / rows.length * 100) : 0}"><div><b class="num">${n}</b><span>/ ${rows.length} 問</span></div></div>
          <p style="margin:0;flex:1;min-width:200px">${n === rows.length ? "すべて正解です。間違えたままの一覧から外れました。" : "間違えた問題は、次の問題復習でもう一度出ます。解説を読んでから、本文に戻ると定着しやすくなります。"}</p></div>
          <ol class="rev" style="list-style:none;padding:0;margin:0;display:grid;gap:8px">${rows.map(r => `<li class="qbox" style="padding:12px 14px"><b style="color:${r.ok ? "var(--ok)" : "var(--ng)"}">${r.ok ? "○" : "✕"}</b>　${esc(r.it.q.q)}<div style="font-size:12.5px;color:var(--muted);margin-top:4px">${r.it.src}・第${(chOf(r.it.ch) || {}).no}章　正解は ${KEYS[r.it.q.choices.findIndex(c => c.ok)]} ${esc(r.it.q.choices.find(c => c.ok).t)}</div></li>`).join("")}</ol>
          <div class="row end" style="margin-top:16px">${wrong.length ? `<button type="button" class="btn line" id="r-again">間違えた問題だけ（${wrong.length}問）</button>` : ""}<button type="button" class="btn" id="r-back">問題復習のはじめに戻る</button></div></section>`;
        if ($("#r-again")) $("#r-again").onclick = () => session(wrong, "間違えた問題の解き直し");
        $("#r-back").onclick = setup;
        window.scrollTo(0, 0);
      }
      q(); window.scrollTo(0, 0);
    }
    setup();
  }).catch(() => { $("#r-body").innerHTML = `<section class="panel"><p class="empty">問題を読み込めませんでした。ページを読み込み直してください。</p></section>`; });
}

// ---------------------------------------------------------------- 用語検索
function pageSearch(){
  const steps = CHS.flatMap(c => c.steps.filter(s => s.kind !== "test").map(s => ({c, s})));
  const chOf = id => CHS.find(c => c.id === id) || {};
  $("#q-body").innerHTML = `<form class="search-big" id="qf" role="search"><input id="q" type="search" placeholder="用語や言葉を入れる（SAR、オルソ補正、宇宙活動法など）" aria-label="さがす言葉" value="${esc(param("q") || "")}"><button class="btn" type="submit">さがす</button></form>
    <p style="font-size:12.5px;color:var(--muted);margin:8px 0 0">用語集（${O.glossary.length}語）と、本文のステップの見出し・要約から探します。</p><div id="qres" style="margin-top:18px"></div>`;
  const mark = (s, q) => esc(s).replace(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), m => `<mark>${m}</mark>`);
  function run(){
    const q = $("#q").value.trim();
    if (!q) { $("#qres").innerHTML = `<p style="font-size:13.5px;color:var(--muted)">よく探される言葉　${["SAR", "NDVI", "太陽同期軌道", "オルソ補正", "宇宙活動法", "ライセンス"].map(w => `<a href="#" data-w="${w}">${w}</a>`).join("　")}</p>`;
      $$("[data-w]").forEach(a => a.onclick = e => { e.preventDefault(); $("#q").value = a.dataset.w; run(); }); return; }
    const lq = q.toLowerCase();
    const g = O.glossary.filter(x => (x.term + " " + x.summary).toLowerCase().includes(lq));
    const st = steps.filter(x => (x.s.title + " " + x.s.lead).toLowerCase().includes(lq)).slice(0, 40);
    history.replaceState(null, "", "?q=" + encodeURIComponent(q));
    $("#qres").innerHTML = `<h3 style="font-size:15px;margin:0 0 4px">用語集 <span style="color:var(--muted);font-weight:400">${g.length}件</span></h3>
      ${g.length ? `<ul class="hits">${g.map(x => { const c = chOf(x.ch); return `<li><a href="${ROOT}learn/#glossary/${encodeURIComponent(x.term)}">${mark(x.term, q)}</a><p>${mark(x.summary, q)}</p><p style="font-size:12px">${c.no ? `<a href="${learn(c.id, x.step)}" style="font-weight:400">第${c.no}章 ${esc(c.title)} で学ぶ →</a>` : ""}</p></li>`; }).join("")}</ul>` : `<p class="empty" style="margin:6px 0 18px">用語集には見つかりませんでした。</p>`}
      <h3 style="font-size:15px;margin:22px 0 4px">本文のステップ <span style="color:var(--muted);font-weight:400">${st.length}件</span></h3>
      ${st.length ? `<ul class="hits">${st.map(x => `<li><a href="${learn(x.c.id, x.s.id)}">${mark(x.s.title, q)}</a><p>第${x.c.no}章 ${esc(x.c.title)}　${mark(x.s.lead, q)}</p></li>`).join("")}</ul>` : `<p class="empty" style="margin:6px 0">本文の見出しには見つかりませんでした。</p>`}`;
  }
  $("#qf").onsubmit = e => { e.preventDefault(); run(); };
  $("#q").oninput = () => { clearTimeout(run.t); run.t = setTimeout(run, 200); };
  run();
}

// ---------------------------------------------------------------- マイノート
function pageNote(){
  let notes = DB.get("sdb-notes-v1", []), cur = notes[0] ? notes[0].id : null, filter = "", chf = "";
  const save = () => DB.set("sdb-notes-v1", notes);
  const chName = id => { const c = CHS.find(x => x.id === id); return c ? `第${c.no}章` : "章なし"; };
  function render(){
    const list = notes.filter(n => (!chf || n.ch === chf) && (!filter || (n.title + n.body + (n.tags || []).join(" ")).toLowerCase().includes(filter.toLowerCase())));
    const n = notes.find(x => x.id === cur);
    $("#n-body").innerHTML = `<section class="panel"><div class="row between" style="margin-bottom:12px"><h2 style="margin:0">マイノート</h2><button type="button" class="btn" id="n-new">新規ノート作成</button></div>
      <div class="notes"><div><input class="input" id="n-q" type="search" placeholder="ノートをさがす" value="${esc(filter)}" aria-label="ノートをさがす">
        <select class="select" id="n-ch" style="margin:8px 0" aria-label="章でしぼる"><option value="">すべての章</option>${CHS.map(c => `<option value="${c.id}" ${chf === c.id ? "selected" : ""}>第${c.no}章 ${esc(c.title)}</option>`).join("")}</select>
        <ul class="nlist">${list.map(x => `<li><button type="button" data-id="${x.id}" ${x.id === cur ? 'aria-current="true"' : ""}><b>${esc(x.title || "（無題）")}</b><small>${chName(x.ch)}　${fmtDate(x.at)}</small></button></li>`).join("") || `<li><p class="empty" style="margin:8px 0">${notes.length ? "見つかりませんでした。" : "ノートはまだありません。"}</p></li>`}</ul></div>
      <div>${n ? `<div class="field"><label for="n-title">題名</label><input class="input" id="n-title" value="${esc(n.title)}" maxlength="80"></div>
        <div class="row" style="gap:12px"><div class="field" style="flex:1;min-width:180px"><label for="n-c">章</label><select class="select" id="n-c"><option value="">章なし</option>${CHS.map(c => `<option value="${c.id}" ${n.ch === c.id ? "selected" : ""}>第${c.no}章 ${esc(c.title)}</option>`).join("")}</select></div>
          <div class="field" style="flex:1;min-width:180px"><label for="n-tags">タグ（読点や空白で区切る）</label><input class="input" id="n-tags" value="${esc((n.tags || []).join(" "))}"></div></div>
        <div class="field"><label for="n-text">本文</label><textarea class="textarea" id="n-text" style="min-height:300px">${esc(n.body)}</textarea></div>
        <div class="row between"><span style="font-size:12px;color:var(--muted)" id="n-saved">自動で保存します</span><span>${n.ch ? `<a class="btn small line" href="${learn(n.ch)}">この章を開く</a>` : ""} <button type="button" class="btn small ghost" id="n-del">${n._sure ? "本当に削除する" : "削除"}</button></span></div>`
        : `<div class="empty">左の一覧からノートを選ぶか、「新規ノート作成」を押してください。<br>章ごとの要点や、間違えやすいところをまとめておけます。</div>`}</div></div></section>`;
    $("#n-new").onclick = () => { const x = {id:"n" + Date.now(), title:"", body:"", ch:chf || "", tags:[], at:new Date().toISOString()}; notes.unshift(x); cur = x.id; save(); render(); $("#n-title").focus(); };
    $("#n-q").oninput = e => { filter = e.target.value; render(); const i = $("#n-q"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); };
    $("#n-ch").onchange = e => { chf = e.target.value; render(); };
    $$(".nlist [data-id]").forEach(b => b.onclick = () => { cur = b.dataset.id; render(); });
    if (n) {
      const upd = () => { n.title = $("#n-title").value; n.body = $("#n-text").value; n.ch = $("#n-c").value; n.tags = $("#n-tags").value.split(/[\s、,]+/).filter(Boolean); n.at = new Date().toISOString(); save(); $("#n-saved").textContent = "保存しました"; };
      ["#n-title", "#n-text", "#n-tags"].forEach(s => $(s).oninput = () => { clearTimeout(upd.t); upd.t = setTimeout(upd, 400); });
      $("#n-c").onchange = () => { upd(); render(); };
      $("#n-title").onchange = () => { upd(); render(); };
      $("#n-del").onclick = () => { if (!n._sure) { n._sure = true; render(); return; } notes = notes.filter(x => x !== n); delete n._sure; cur = notes[0] ? notes[0].id : null; save(); render(); toast("ノートを削除しました"); };
    }
  }
  render();
}

// ---------------------------------------------------------------- メモ（付せん）
function pageSticky(){
  const COLORS = [["yellow", "黄"], ["blue", "青"], ["green", "緑"], ["pink", "桃"], ["gray", "灰"]];
  let memos = DB.get("sdb-sticky-v1", []), color = "yellow", show = [];
  const save = () => DB.set("sdb-sticky-v1", memos);
  function render(){
    const list = memos.filter(m => !show.length || show.includes(m.color));
    $("#k-body").innerHTML = `<section class="panel"><div class="row between" style="margin-bottom:14px"><h2 style="margin:0">メモ</h2>
      <div class="row"><span style="font-size:13px;color:var(--muted)">色</span>${COLORS.map(([k, t]) => `<button type="button" class="swatch c-${k}" data-c="${k}" aria-pressed="${color === k}" aria-label="${t}"></button>`).join("")}<button type="button" class="btn" id="k-new">メモを作成</button></div></div>
      <div class="row" style="margin-bottom:14px;font-size:13px"><span style="color:var(--muted)">しぼる</span>${COLORS.map(([k, t]) => `<label class="row" style="gap:4px"><input type="checkbox" data-f="${k}" ${show.includes(k) ? "checked" : ""}><span class="swatch c-${k}" style="width:14px;height:14px"></span>${t}</label>`).join("")}</div>
      ${list.length ? `<div class="sticky-grid">${list.map(m => `<div class="sn c-${m.color}"><textarea data-id="${m.id}" aria-label="メモ" maxlength="1000">${esc(m.text)}</textarea><div class="sf"><span>${fmtDate(m.at)}</span><button type="button" data-del="${m.id}">${m._sure ? "本当に削除" : "削除"}</button></div></div>`).join("")}</div>`
        : `<p class="empty">${memos.length ? "この色のメモはありません。" : "覚えておきたい数字や、本番で迷いそうなことを、付せんのように残せます。"}</p>`}</section>`;
    $$("[data-c]").forEach(b => b.onclick = () => { color = b.dataset.c; render(); });
    $("#k-new").onclick = () => { const m = {id:"k" + Date.now(), text:"", color, at:new Date().toISOString()}; memos.unshift(m); save(); render(); const t = $(`[data-id="${m.id}"]`); if (t) t.focus(); };
    $$("[data-f]").forEach(b => b.onchange = () => { show = $$("[data-f]").filter(x => x.checked).map(x => x.dataset.f); render(); });
    $$(".sn textarea").forEach(t => t.oninput = () => { const m = memos.find(x => x.id === t.dataset.id); m.text = t.value; m.at = new Date().toISOString(); clearTimeout(t._t); t._t = setTimeout(save, 300); });
    $$("[data-del]").forEach(b => b.onclick = () => { const m = memos.find(x => x.id === b.dataset.del); if (!m._sure) { m._sure = true; render(); return; } memos = memos.filter(x => x !== m); save(); render(); toast("メモを削除しました"); });
  }
  render();
}

// ---------------------------------------------------------------- チャレンジ
function pageChallenge(){
  const L = challenges(), got = L.filter(x => x.got).length;
  $("#h-body").innerHTML = `<section class="panel"><div class="row between" style="margin-bottom:8px"><h2 style="margin:0">チャレンジ</h2><span style="font-size:14px">達成 <b class="num" style="font-size:20px">${got}</b> / ${L.length}</span></div>
    ${bar(got / L.length * 100, "gold")}<p style="font-size:13px;color:var(--muted);margin:10px 0 0">小さな目標を1つずつ。連続が途切れても、また今日から数え直せます。</p></section>
    <section class="panel"><h2>挑戦中</h2><div style="display:grid;gap:8px">${L.filter(x => !x.got).map(chalHTML).join("") || `<p class="empty">すべて達成しました。</p>`}</div></section>
    ${got ? `<section class="panel"><h2>達成したチャレンジ</h2><div style="display:grid;gap:8px">${L.filter(x => x.got).map(chalHTML).join("")}</div></section>` : ""}`;
}

// ---------------------------------------------------------------- お知らせ
function pageNotice(){
  const N = window.NOTICES || [];
  const kindTag = k => k === "新着記事" ? "green" : k === "お知らせ" ? "gray" : "";
  $("#o-body").innerHTML = N.length ? `<ul class="notice-list" style="gap:0">${N.map(n => `<li style="padding:12px 0;border-bottom:1px solid var(--line2)"><time>${fmtDate(n.date)}</time><span class="tag ${kindTag(n.kind)}">${esc(n.kind)}</span><a href="${ROOT + n.url}">${esc(n.title)}</a></li>`).join("")}</ul>` : `<p class="empty">お知らせはありません。</p>`;
}

// ---------------------------------------------------------------- 記録と設定
function pageSettings(){
  function render(){
    const v = focus(), keys = DB.keys("sdb-"), size = keys.reduce((a, k) => a + JSON.stringify(DB.get(k, null)).length, 0);
    const A = window.S2D.auth, u = A && A.user, esc = t => String(t || "").replace(/[<>&"]/g, "");
    const acct = u ? `<section class="panel" id="account"><h2>ログイン</h2><p style="font-size:13.5px;margin:-4px 0 12px"><b>${esc(u.email)}</b> でログインしています。学習の記録は、ほかの端末と同じになります${A.status === "error" ? "が、<b style=\"color:var(--ng)\">いまは保存できていません。通信を確かめてください。</b>" : "。"}</p>
        <button type="button" class="btn line" id="g-out">ログアウト</button><p style="font-size:12.5px;color:var(--muted);margin:8px 0 0">ログアウトすると、このブラウザの中の学習記録は消えます（保存先には残るので、ログインし直すと戻ります）。</p></section>`
      : `<section class="panel" id="account"><h2>ログイン</h2><p style="font-size:13.5px;margin:-4px 0 12px">ログインすると、スマホとパソコンなど、ほかの端末でも続きから学べます。パスワードは使わず、メールアドレスだけでログインできます。</p><a class="btn gold" href="${ROOT}login/?next=my/settings/">ログインする</a></section>`;
    const mailBox = u ? `<section class="panel" id="mail"><h2>ご案内のメール</h2><p style="font-size:13.5px;margin:-4px 0 12px">最初の1週間の進め方や、始めて数日たったころの「5分だけ、続きから」、講座の続きや料金のご案内（友だちの紹介など）を、ときどき（多くて月2通）メールでお送りします。いつでも止められます。ログインのメールや、お支払いの知らせは、ここの選択にかかわらず届きます。</p>
        <label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" id="g-mail" ${render.mail ? "checked" : ""} ${render.mail == null ? "disabled" : ""}>ご案内のメールを受け取る</label><p id="g-mmsg" style="font-size:13px;margin:8px 0 0" role="status"></p></section>` : "";
    $("#g-body").innerHTML = acct + (u ? '<div id="invite"></div>' : "") + mailBox + lineBox(u) + `<section class="panel"><h2>今日の目標</h2><p style="font-size:13.5px;color:var(--muted);margin:-4px 0 12px">1日に終えるステップの数の目標です。マイページの7日間のグラフと、学習画面の上の帯で使います。</p>
      <div class="seg" role="group">${[1, 3, 5].map(n => `<button type="button" data-goal="${n}" aria-pressed="${v.goal === n}">${n}ステップ</button>`).join("")}</div>
      <div class="field" id="pace" style="margin-top:16px"><span>読み終えたい日（任意）</span><p style="font-size:13px;color:var(--muted);margin:0 0 8px">決めると、残りのステップ（会員の章を含む全章）から、1日に進める数の目安を出します。次の試験の日程が出たら、その2〜3週前にすると、章末テストと模擬試験の時間が取れます。</p>
        <div class="row"><input type="date" id="g-by" value="${v.by || ""}" min="${today()}" style="font-size:15px;padding:6px 8px">${v.by ? '<button type="button" class="btn ghost" id="g-by-x">外す</button>' : ""}</div>
        <p id="g-pace" style="font-size:13.5px;margin:8px 0 0" role="status">${paceText(pace(v))}${(() => { const p = pace(v); if (!p || !p.per || p.days < 1) return ""; if (p.per > 5) return `<br><span style="color:var(--muted)">今日の目標は5ステップまでなので、5ステップずつでは間に合いません。日付を後ろにするか、1日に${p.per}ステップ以上進めてください。</span>`; const g = [1, 3, 5].find(n => n >= p.per); return g !== v.goal ? `　<button type="button" class="btn line" data-goal="${g}" style="padding:2px 10px;font-size:13px">今日の目標を${g}ステップにする</button>` : ""; })()}</p></div></section>
<section class="panel" id="home-icon"><h2>スマホのホーム画面に置く</h2><p style="font-size:13.5px;margin:-4px 0 10px">すき間の時間にすぐ続きを開けるよう、学習ページをアプリのようにホーム画面に置けます。端末によっては、アイコンから開いた画面の記録とログインがブラウザと別になります。そのときは、アイコンから開いた画面でもログインしてください。メールのリンクはブラウザで開くので、その画面ではメールに届く6桁の番号を入れます。ログインすれば、どちらから開いても記録は同じです。</p><ul style="font-size:13.5px;margin:0;padding-left:1.4em;line-height:1.9"><li>iPhone は Safari で開き、共有ボタン（四角から上向きの矢印。画面の下か「…」の中にあります）を押して「ホーム画面に追加」</li><li>Android は Chrome で開き、右上の3つの点を押して「ホーム画面に追加」</li></ul></section>
      <section class="panel"><h2>ご意見をお寄せください</h2><p style="font-size:13.5px;margin:-4px 0 12px">講座への感想・要望・使いにくい所を、いつでも受け付けています。いただいた声は、教材と画面の見直しに使います。</p><a class="btn line" href="${ROOT}feedback/?from=記録と設定">ご意見を送る</a>　<a class="btn line" href="https://line.me/R/oaMessage/@690hrwei/?%E3%81%94%E6%84%8F%E8%A6%8B%20" target="_blank" rel="noopener" title="「ご意見」が入った状態で LINE が開きます">LINE で送る</a></section>
      <section class="panel"><h2>学習の記録</h2><p style="font-size:13.5px;margin:-4px 0 12px">${u ? "記録は、このブラウザの中と、ログインの保存先に" : "記録は、このブラウザの中にだけ"}保存されています（${keys.length}項目・約${Math.max(1, Math.round(size / 1024))}KB）。${u ? "" : "運営者には送られません。"}</p>
      <div class="field"><span>別の端末に移す</span><p style="font-size:13px;color:var(--muted);margin:0 0 8px">いまの記録をファイルに書き出し、別の端末やブラウザの「読み込む」で取り込めます。</p>
        <div class="row"><button type="button" class="btn" id="g-exp">記録を書き出す</button><label class="btn line" for="g-imp" style="cursor:pointer">記録を読み込む</label><input type="file" id="g-imp" accept="application/json,.json" class="vh"></div><p id="g-msg" style="font-size:13px;margin:8px 0 0" role="status"></p></div>
      <div class="field" style="margin-top:20px"><span>記録を消す</span><p style="font-size:13px;color:var(--muted);margin:0 0 8px">進み具合、解答、テストの結果、ノート、メモをすべて消します。${u ? "ログインの保存先の記録も消えます。" : ""}元に戻せません。</p>
        <button type="button" class="btn ghost" id="g-clr" style="color:var(--ng);border-color:#e7b9b0">${render.sure ? "本当にすべて消す" : "このブラウザの学習記録を消す"}</button></div></section>`;
    if (u) inviteBox($("#invite"));
    if (u && A.client) A.client().then(sb => sb.rpc("org_seat_of_me")).then(({data}) => { if (data && data.length && $("#account")) $("#account").insertAdjacentHTML("beforeend",
      `<p style="font-size:13px;margin:12px 0 0;padding:10px 12px;background:#f4f7fb;border-radius:8px">法人の受講者として登録されています（${data.map(o => esc(o.name)).join("、")}）。法人の担当者は、あなたの終えたステップの数・最後に学んだ日・模擬試験の最高点を見られます。解答やノートの中身は見られません。</p>`); }).catch(() => {});
    if ($("#g-mail")) $("#g-mail").onchange = async e => {
      const on = e.target.checked; e.target.disabled = true;
      try { const sb = await A.client(); const {error} = await sb.from("profiles").update({marketing_ok: on, marketing_at: new Date().toISOString()}).eq("id", u.id); if (error) throw error;
        render.mail = on; $("#g-mmsg").textContent = on ? "受け取る設定にしました。" : "受け取らない設定にしました。"; }
      catch(err) { e.target.checked = !on; $("#g-mmsg").textContent = "変えられませんでした。時間をおいてもう一度お試しください。"; }
      e.target.disabled = false;
    };
    if (u && render.mail === undefined) { render.mail = null;
      A.client().then(sb => sb.from("profiles").select("marketing_ok").eq("id", u.id).maybeSingle()).then(({data}) => { render.mail = !!(data && data.marketing_ok); render();
        if (location.hash === "#mail" && $("#mail")) { $("#mail").scrollIntoView({block: "center"}); $("#mail").style.outline = "2px solid var(--gold, #e0a21b)"; } }).catch(() => {}); }
    if (u) lineWire(render);
    if ($("#g-out")) $("#g-out").onclick = async () => { $("#g-out").disabled = true; await A.signOut(); render(); toast("ログアウトしました"); };
    if ($("#g-by")) $("#g-by").onchange = e => { const f = focus(); if (e.target.value) f.by = e.target.value; else delete f.by; DB.set("sdb-focus-v1", f); render(); };
    if ($("#g-by-x")) $("#g-by-x").onclick = () => { const f = focus(); delete f.by; DB.set("sdb-focus-v1", f); render(); toast("読み終えたい日を外しました"); };
    $$("[data-goal]").forEach(b => b.onclick = () => { const f = focus(); f.goal = +b.dataset.goal; DB.set("sdb-focus-v1", f); render(); toast("目標を変えました"); });
    $("#g-exp").onclick = () => { const blob = new Blob([JSON.stringify(DB.exportAll(), null, 1)], {type:"application/json"}); const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `sdb-course-記録-${today()}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); $("#g-msg").textContent = "書き出しました。"; };
    $("#g-imp").onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { DB.importAll(JSON.parse(t)); render(); $("#g-msg").textContent = "読み込みました。"; }).catch(err => { $("#g-msg").textContent = "読み込めませんでした（" + err.message + "）。"; }); };
    $("#g-clr").onclick = () => { if (!render.sure) { render.sure = true; render(); return; } render.sure = false; DB.clear("sdb-"); render(); toast("学習記録を消しました"); };
  }
  render();
  if (window.S2D.auth) window.S2D.auth.onChange(() => render());
  if (location.hash === "#account") setTimeout(() => { const a = $("#account"); if (a) a.scrollIntoView(); }, 0);
}


// ---- LINE の毎朝の学習案内（2026-12-16。supabase/line.sql、送るのは非公開のリポジトリの ops/line/daily.py）
// 受け取るかどうかを本人がボタンで選ぶ。初めは受け取らない。つなぐには、6桁のコードを公式アカウントに送る（送る文が入った状態で LINE が開く）
const LINE_ID = "@690hrwei";
function lineBox(u){
  const head = `<section class="panel" id="line"><h2>LINE で毎朝の学習案内</h2><p style="font-size:13.5px;margin:-4px 0 12px">次に学ぶステップと、そのステップに音声解説や動画があればその案内を、毎朝7時半ごろに LINE で1通お届けします。続きのステップは、学習の記録から選びます。いつでも止められます。</p>`;
  if (!u) return head + `<p style="font-size:13.5px;margin:0">ログインすると使えます。</p></section>`;
  const v = lineBox.v;
  if (v === undefined || v === null) return head + `<p style="font-size:13px;color:var(--muted);margin:0">読み込んでいます…</p></section>`;
  if (v === false) return head + `<p style="font-size:13px;margin:0">いまは読み込めませんでした。時間をおいて開き直してください。</p></section>`;
  if (v.linked) return head + `<div class="seg" role="group" aria-label="毎朝の学習案内"><button type="button" data-line="on" aria-pressed="${v.daily_on}">受け取る</button><button type="button" data-line="off" aria-pressed="${!v.daily_on}">受け取らない</button></div>
      <p id="ln-msg" style="font-size:13px;margin:8px 0 0" role="status">${v.daily_on ? "いまは受け取る設定です。" : "いまは受け取らない設定です。"}LINE の中でも、「停止」「再開」と送るか、学習案内の下のボタンで切り替えられます。</p>
      <p style="font-size:12.5px;color:var(--muted);margin:10px 0 0">火曜と金曜の記事の配信は、LINE で「記事停止」「記事再開」と送るか、トークの下のボタンで切り替えられます。<button type="button" id="ln-unlink" style="background:none;border:0;padding:0;color:var(--blue,#1f5f99);text-decoration:underline;cursor:pointer;font-size:inherit">LINE とのつながりを外す</button></p></section>`;
  const code = lineBox.code;
  if (!code) return head + `<p style="font-size:13px;margin:0 0 10px">はじめに、LINE の公式アカウントとこの学習ページをつなぎます。</p><button type="button" class="btn gold" id="ln-link">LINE とつなぐ</button><p id="ln-msg" style="font-size:13px;margin:8px 0 0" role="status"></p></section>`;
  const msg = "連携コード " + code;
  return head + `<ol style="font-size:13.5px;margin:0 0 10px;padding-left:1.4em;line-height:1.9"><li>まだなら、公式アカウントを友だちに追加します。<a href="https://line.me/R/ti/p/${LINE_ID}" target="_blank" rel="noopener">友だちに追加する</a></li>
      <li>下のボタンで LINE を開き、入っている文をそのまま送ります。コードは <b style="font-size:16px;letter-spacing:.1em">${code}</b>（30分有効）</li>
      <li>LINE に「つながりました」と届いたら完了です。このページの「確かめる」で表示が変わります。</li></ol>
      <div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn gold" href="https://line.me/R/oaMessage/${LINE_ID}/?${encodeURIComponent(msg)}" target="_blank" rel="noopener">LINE を開いてコードを送る</a><button type="button" class="btn line" id="ln-check">確かめる</button></div>
      <p id="ln-msg" style="font-size:13px;margin:8px 0 0" role="status"></p></section>`;
}
function lineWire(render){
  const A = window.S2D.auth; if (!A || !A.client) return;
  const fail = () => { const m = $("#ln-msg"); if (m) m.textContent = "変えられませんでした。時間をおいてもう一度お試しください。"; };
  const call = (fn, args) => A.client().then(sb => sb.rpc(fn, args || {})).then(({data, error}) => { if (error) throw error; return data; });
  const load = () => call("line_me").then(v => { lineBox.v = v || {linked: false, daily_on: false}; if (lineBox.v.linked) lineBox.code = null; render(); }, () => { lineBox.v = false; render(); });
  if (lineBox.v === undefined) { lineBox.v = null; load().then(() => { const el = $("#line"); if (location.hash === "#line" && el) { el.scrollIntoView({block: "center"}); el.style.outline = "2px solid var(--gold, #e0a21b)"; } }); return; }
  $$("[data-line]").forEach(b => b.onclick = () => { b.disabled = true; call("line_daily_set", {p_on: b.dataset.line === "on"}).then(v => { lineBox.v = v; render(); toast(v.daily_on ? "毎朝の学習案内を受け取る設定にしました" : "毎朝の学習案内を止めました"); }).catch(() => { b.disabled = false; fail(); }); });
  if ($("#ln-link")) $("#ln-link").onclick = e => { e.target.disabled = true; call("line_link_code").then(c => { lineBox.code = c; render(); }).catch(() => { e.target.disabled = false; fail(); }); };
  if ($("#ln-check")) $("#ln-check").onclick = () => load().then(() => { if (!(lineBox.v && lineBox.v.linked) && $("#ln-msg")) $("#ln-msg").textContent = "まだつながっていません。LINE でコードを送ってから、もう一度押してください。"; });
  if ($("#ln-unlink")) $("#ln-unlink").onclick = () => call("line_unlink").then(v => { lineBox.v = v; render(); toast("LINE とのつながりを外しました"); }).catch(fail);
}

// ---- 友だちの紹介
// 紹介のリンクで来た人の番号（60日まで）
function bookCode(){
  const r = DB.get("sdb-code-v1", null);
  return r && r.c && (Date.now() - r.at) < 60 * 864e5 ? r.c : "";
}
function refCode(){
  const r = DB.get("sdb-ref-v1", null);
  return r && r.c && (Date.now() - r.at) < 60 * 864e5 ? r.c : null;
}
// 招待の欄：ログインしている人に、自分の紹介のリンクと、紹介した人数を出す
async function inviteBox(el){
  const A = window.S2D.auth; if (!el || !A || !A.user) return;
  el.innerHTML = `<section class="panel" id="invite-box"><h2>友だちを招待する</h2><p style="margin:-4px 0 0;color:var(--muted)">リンクを作っています…</p></section>`;
  try {
    const sb = await A.client();
    const {data: code, error} = await sb.rpc("my_ref_code"); if (error || !code) throw error || 0;
    const {count} = await sb.from("referrals").select("id", {count: "exact", head: true});
    const url = "https://satellite-to-decision.com/?ref=" + code;
    const text = "サテライトデータビジネス検定の対策講座。第1〜2章と10問力試しは無料で学べます。このリンクから会員になると、初回が560円引きになります";
    el.innerHTML = `<section class="panel" id="invite-box"><h2>友だちを招待する</h2>
      <p style="margin:-4px 0 10px;font-size:13.5px">このリンクから友だちが初めて会員になると、<b>友だちは初回のお支払いが560円引き</b>、<b>あなたには560円分の割引</b>（次のお支払いから引かれます。会員でないときは、会員になったときに付きます）。</p>
      <div class="row" style="gap:8px;flex-wrap:wrap"><input id="inv-url" readonly value="${url}" style="flex:1;min-width:220px" onclick="this.select()"><button type="button" class="btn" id="inv-copy">コピー</button>
      <a class="btn line" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}">Xで紹介する</a>
      <a class="btn line" target="_blank" rel="noopener" href="https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}">LINEで送る</a></div>
      <p style="margin:10px 0 0;font-size:13px;color:var(--muted)">これまでに会員になった友だちは <b style="color:var(--ink)">${count || 0}人</b>　<a href="${ROOT}terms/#referral">紹介の決まり</a></p></section>`;
    $("#inv-copy").onclick = () => { const i = $("#inv-url"); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(() => toast("コピーしました"), () => { document.execCommand("copy"); toast("コピーしました"); }); };
  } catch(e) { el.innerHTML = ""; }
}

// ---- 会員プラン（申し込み・契約の確認）
// 2026-12-15 から、個人向けの会員プランは月額1,480円の1つだけ（佐藤さんの決定）。1つの契約で、全講座・業界別レポート・PDF版・AI に聞くが使える
// （判定は supabase/all_access.sql の is_member_of）。前からの買い切り・年額・講座ごとの契約は、その料金と期限のまま続き、同じように全部使える（佐藤さんの決定）
// 特商法の表示と利用規約が整うまでは、申し込みのボタンを出さない（?preview=1 のときだけ出す。動作の確認用）
const SALES_OPEN = true;
const PLAN = {m: 1480, name: "会員プラン（全講座見放題）"};
// 会員プランに含まれるもの（scripts/build.py の PLAN_INCLUDES と同じ。直すときは両方）
const PLAN_INCLUDES = [
  ["サテライトデータビジネス検定 対策講座", "第3〜11章と模擬試験2回"],
  ["衛星データビジネス活用講座", "第2〜12章（実務演習・章末問題・実務形式の総合演習）"],
  ["衛星データ解析エンジニア講座 超入門", "全6回（第2〜6回は会員の回）"],
  ["観測・測位・通信・気象・衛星開発・宇宙輸送・データセンター衛星の講座", "地球観測の基礎・衛星測位の基礎・測位ビジネス活用・衛星通信の基礎・衛星通信ビジネス活用・気象衛星の基礎・気象データ活用・衛星開発の基礎・宇宙輸送の技術とビジネス・データセンター衛星の基礎の第2章から"],
  ["業界別 衛星データ利活用レポート", "公開中のすべての業界の本文"],
  ["PDF版「衛星データビジネスの基礎」", "お名前の透かし入りの PDF を受け取れます"],
  ["サットAI", "会員の章とレポートも根拠にして、1日60回まで"],
  ["衛星データの要件の相談（RFI・RFP）", "Satellite to Decision からの回答と、データ提供事業者の紹介の希望を、何件でも、何度でも相談できます"],
  ["サットSPACE（交流の場）", "宇宙と宇宙の外の会社・人をさがして、つながりの申請（月20件まで）とメッセージ"]
];
// 前からの講座ごとの契約の名前（ご利用中の表示だけに使う）
const PLAN_COURSES = {
  sdb: {short: "検定対策講座"}, marketer: {short: "ビジネス活用講座"}, analysis: {short: "解析エンジニア講座"}, report: {short: "業界別レポート 個人版"}
};
// 会員プランの「すぐ使える資料」（2026-12-14 佐藤さんの依頼。PDF は scripts/downloads.mjs で作る。中身は公開している範囲だけ）
const PLAN_DL = [
  ["sdb-study-plan.pdf", "学習計画表（試験日から逆算する）", "1日30分・15分の2通り。日付を書き込んで使う"],
  ["sdb-checklist.pdf", "6科目の要点チェックリスト", "各ステップの要点を1行ずつ。説明できたら印を付ける"],
  ["sdb-glossary.pdf", "用語集（80語）", "章ごとに一言の説明。覚えた言葉に印を付ける"],
  ["report-transport-summary.pdf", "業界別レポート 鉄道会社向け（要約版）", "衛星データで鉄道のどの判断が変わるか。出典つき"],
  ["eo-company-map.pdf", "衛星データの事業者の地図（一部）", "種類ごとに事業者を並べた1枚。順位なし"]
];
function pagePlan(){
  const A = window.S2D.auth, box = $("#g-body"), qs = new URLSearchParams(location.search);
  const preview = qs.get("preview") === "1";
  const open = SALES_OPEN || preview;
  const back = location.origin + location.pathname + (preview ? "?preview=1" : "");
  const yen = n => n.toLocaleString("ja-JP") + "円";
  const day = s => { const d = new Date(s); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`; };
  const esc = t => String(t || "").replace(/[<>&"]/g, "");
  // 会員の範囲の量（scripts/build.py の plan_volume が assets/plan-volume.js に書く。無いページでは出さない）
  const VOL = window.PLAN_VOLUME || {items: [], total: ""};
  // 分野の講座の名前と数は目次から（plan-volume.js）。講座を足しても書き忘れないように（2026-12-17 成長の打ち手）
  const INC = PLAN_INCLUDES.map(([a, b], i) => i === 3 && VOL.fields ? [a, `${VOL.fields}の第2章から`] : [a, b]);
  const freeFields = VOL.fieldCount ? `分野の講座（上の${VOL.fieldCount}講座）の第1章` : "観測・測位・通信・気象と分野をまたぐ講座の第1章";
  const incl = `<ul class="plan-incl">${INC.map(([a, b], i) => `<li><b>${a}</b><span>${b}</span>${VOL.items[i] ? `<span class="plan-vol">${VOL.items[i]}</span>` : ""}</li>`).join("")}</ul>${VOL.total ? `<p class="plan-vol-total">${VOL.total}</p>` : ""}`;
  const terms = `<section class="panel"><h2>お申し込みの前に</h2><table class="plan-terms"><tbody>
    <tr><th>料金</th><td>月額 ${yen(PLAN.m)}／月（税込）</td></tr>
    <tr><th>使えるもの</th><td>${INC.map(([a, b]) => `${a}（${b}）`).join("、")}。独自資格（衛星データビジネス活用検定〔仮〕）の受験料1,000円は別にかかります</td></tr>
    <tr><th>お支払いの時期</th><td>お申し込みのときに初回分をお支払いいただき、以後は1か月ごとに、同じ日に自動で更新・お支払いとなります</td></tr>
    <tr><th>お支払いの方法</th><td>クレジットカード（Stripe の画面で入力します。カードの番号は当方に届きません）</td></tr>
    <tr><th>見積書・領収書</th><td>会社の経費で申し込む方へ。見積書・請求書・領収書の発行が可能です。<a href="${ROOT}contact/?kind=paperwork">お問い合わせ</a>から、お申し込みのメールアドレスと宛名を添えてご依頼ください。チームでまとめて使うときは<a href="${ROOT}business/">法人の方へ</a></td></tr>
    <tr><th>使い始め</th><td>お支払いが済むと、すぐに上のすべてが使えるようになります</td></tr>
    <tr><th>解約</th><td>このページの「契約の確認・解約」から、いつでも手続きできます。解約しても、お支払い済みの期間の終わりまで使えます。次の更新日からは請求されません。期間の途中の解約による日割りの返金はありません</td></tr>
    <tr><th>無料の範囲</th><td>検定対策講座の第1〜2章と10問力試し、ビジネス活用講座の第1章、解析エンジニア講座の第1回、${freeFields}、業界別レポートの要約版は、会員でなくても使えます</td></tr>
    </tbody></table><p class="plan-fine"><a href="${ROOT}legal/">特定商取引法に基づく表示</a>　<a href="${ROOT}terms/">利用規約</a>　<a href="${ROOT}privacy/">プライバシーポリシー</a></p></section>`;
  const btn = open ? `<button type="button" class="btn gold" data-plan="monthly">月額 ${yen(PLAN.m)} で申し込む</button>` : "";
  const cards = `<div class="plan-cards one">
    <div class="plan-card best"><span class="plan-tag">全講座見放題</span><h3>${PLAN.name}</h3><p class="plan-price">${yen(PLAN.m)}<small>／月（税込）</small></p><p>この1つで、次のすべてが使えます。いつでも解約できます</p>${incl}${btn}</div></div>
    ${open ? `<p class="plan-consent">お申し込みのボタンを押すと、<a href="${ROOT}terms/" target="_blank" rel="noopener">利用規約</a>と<a href="${ROOT}privacy/" target="_blank" rel="noopener">プライバシーポリシー</a>に同意したことになります。お支払いの前に、Stripe の画面で金額と更新の条件をもう一度確かめられます。</p>` : `<p class="soon-note" style="margin-top:14px">会員プランのお申し込みは、まもなく始まります。</p>`}`;
  const cardsNoBtn = cards.split(btn).join("");
  const say = (t, bad) => { const p = $("#pl-msg"); if (p) { p.textContent = t; p.style.color = bad ? "var(--ng)" : ""; } };

  async function call(fn, body){
    const sb = await A.client();
    const {data, error} = await sb.functions.invoke(fn, {body});
    if (error) { let m = ""; try { m = (await error.context.json()).error; } catch(e) {} throw new Error(m || error.message); }
    return data;
  }
  const isLive = r => !!r && ["active", "trialing", "past_due"].includes(r.status) && !(r.plan === "buyout" && r.current_period_end && new Date(r.current_period_end) <= new Date());
  // 会員の契約（講座のどれか。前からの講座ごとの契約も含む）。有効なものを先に
  async function myRows(){
    const sb = await A.client();
    let r = await sb.from("subscriptions").select("course,status,plan,current_period_end").in("course", Object.keys(PLAN_COURSES));
    if (r.error) r = await sb.from("subscriptions").select("status,plan,current_period_end");
    return (r.data || []).sort((a, b) => isLive(b) - isLive(a));
  }

  async function render(){
    if (!A || !A.user) {
      box.innerHTML = `<section class="panel"><h2>会員プラン　月額${yen(PLAN.m)}で全講座見放題</h2><p style="margin:-4px 0 14px">お申し込みには、先にログインしてください（メールアドレスだけでログインできます）。</p>${refCode() ? `<p class="soon-note" style="margin:0 0 12px">ご紹介のリンクから来られた方は、初めてのお申し込みに限り、初回のお支払いが<b>560円引き</b>になります。</p>` : ""}<a class="btn gold" href="${ROOT}login/?next=${encodeURIComponent("my/plan/")}">ログインする</a></section>` + cardsNoBtn + terms;
      return;
    }
    box.innerHTML = `<section class="panel"><p>契約の状態を確かめています…</p></section>`;
    let rows = [];
    try { rows = await myRows(); } catch(e) {}
    const row = rows[0] || null, live = isLive(row);
    if (live && !A.member) A.refreshMember();
    if (live) {
      const justPaid = qs.get("done") === "1";
      // 2026-12-14（成長の打ち手）：お支払いの直後に、学び始める入口がなく「契約の確認・解約」だけが出ていた
      const startBox = `<section class="panel"${justPaid ? ' style="border:2px solid #e0a21b"' : ""}><h2>${justPaid ? "お申し込みありがとうございます。会員になりました" : "会員の章を学ぶ"}</h2><p style="margin:-4px 0 12px">全講座の会員の章が使えます。検定対策講座の会員の章は第3章からです。</p><a class="btn gold" href="${ROOT}learn/#ch03">第3章から学ぶ</a><p style="margin:14px 0 0;font-size:14px">衛星データで調べたいことがあるときは、<a href="${ROOT}business/rfp/">要件の相談（RFI・RFP）</a>から何度でもご相談いただけます。</p><h3 style="margin:18px 0 6px;font-size:15px">すぐ使える資料（PDF・${PLAN_DL.length}つ）</h3><ul style="margin:0;padding-left:1.2em;font-size:14px">${PLAN_DL.map(d => `<li style="margin:0 0 6px"><a href="${ROOT}assets/dl/${d[0]}" download>${d[1]}</a><br><span style="font-size:12.5px;color:var(--muted)">${d[2]}</span></li>`).join("")}</ul>${justPaid ? `<p style="font-size:13px;color:var(--muted);margin:10px 0 0">${row.plan === "buyout" ? "買い切りは自動の更新がないので、解約の手続きは要りません。使える期限は、このページの下に出ます。" : "お支払いの記録の確認と解約は、このページの下の「契約の確認・解約」（Stripe の画面）からいつでもできます。"}領収書が要るときは<a href="${ROOT}contact/?kind=paperwork">お問い合わせ</a>から。</p>` : ""}</section>`;
      const kind = row.plan === "buyout" ? "買い切り" : row.plan === "yearly" ? "年額プラン" : row.plan === "org" ? "法人のライセンス" : "月額プラン";
      const legacy = (row.course && row.course !== "sdb") || row.plan === "buyout" || row.plan === "yearly";
      const what = (legacy && row.course && PLAN_COURSES[row.course] ? PLAN_COURSES[row.course].short + "の" : "") + kind;
      const until = row.current_period_end ? (row.plan === "buyout" || row.plan === "org" ? "使える期限は " + day(row.current_period_end) + (row.plan === "buyout" ? "（自動の更新はありません）" : "") : "次の更新日は " + day(row.current_period_end)) : "";
      box.innerHTML = startBox + `<section class="panel"><h2>会員プラン（全講座見放題）</h2><p style="margin:-4px 0 6px"><b>${what}</b>をご利用中です。${legacy ? "お申し込みのときの料金と期間のまま、下のすべてを使えます。" : ""}${row.status === "past_due" ? '<b style="color:var(--ng)">お支払いが確認できていません。カードの情報をご確認ください。</b>' : ""}</p>
        <p style="font-size:13.5px;color:var(--muted);margin:0 0 14px">${until}</p>
        ${incl}
        ${row.plan === "buyout" || row.plan === "org" ? `<span id="pl-portal"></span>` : `<button type="button" class="btn line" id="pl-portal">契約の確認・解約</button>`}<p id="pl-msg" role="status" style="font-size:13px;margin:10px 0 0"></p></section><div id="invite"></div>` + `<section class="panel"><h2>ご意見をお寄せください（解約を考えている方も）</h2><p style="font-size:13.5px;margin:-4px 0 12px">講座への感想・要望・使いにくい所を、いつでも受け付けています。いただいた声は、教材と画面の見直しに使います。</p><a class="btn line" href="${ROOT}feedback/?from=会員プラン（${qs.get('done') === '1' ? 'お申し込みの直後' : '契約中'}）">ご意見を送る</a>　<a class="btn line" href="https://line.me/R/oaMessage/@690hrwei/?%E3%81%94%E6%84%8F%E8%A6%8B%20" target="_blank" rel="noopener" title="「ご意見」が入った状態で LINE が開きます">LINE で送る</a></section>` + terms;
      inviteBox($("#invite"));
      if ($("#pl-portal").tagName === "BUTTON") $("#pl-portal").onclick = async () => { $("#pl-portal").disabled = true; say("開いています…");
        try { const d = await call("stripe-portal", {back}); location.href = d.url; } catch(e) { say("開けませんでした。時間をおいて、もう一度お試しください。", true); $("#pl-portal").disabled = false; } };
      return;
    }
    const ended = row ? '<p style="font-size:13.5px;margin:0 0 10px">以前の契約は終了しています。もう一度お申し込みいただけます。</p>' : "";
    const refNote = refCode() && !row ? `<p class="soon-note" style="margin:10px 0 0">ご紹介のリンクから来られた方は、初めてのお申し込みに限り、初回のお支払いが<b>560円引き</b>になります（Stripe の画面に表示されます）。</p>` : "";
    // 特典コード：本の巻末のコードと、紹介パートナーのコード（2026-12-14。初めての方は初回が割引）
    const affNote = DB.affCode && DB.affCode() && !row ? `<p class="soon-note" style="margin:10px 0 0">紹介パートナーのリンクから来られた方は、初めてのお申し込みに限り、初回のお支払いが割引になります（Stripe の画面に表示されます）。</p>` : "";
    const bookBox = !row ? `<p style="margin:12px 0 0;font-size:14px"><label for="pl-code">特典コード（本の巻末のコード、サットAIの特典、または紹介パートナーのコード）</label><br><input id="pl-code" type="text" inputmode="latin" autocomplete="off" maxlength="20" value="${esc(bookCode())}" placeholder="たとえば BOOK1M" style="max-width:220px;text-transform:uppercase"> <span style="font-size:13px;color:var(--muted)">本の特典コードを入れて申し込むと、最初の1か月が無料になります（初めての方）。サットAIの特典コードは、最初の6か月が半額になります（初めての方）。紹介パートナーのコードは、初めての方の初回のお支払いが割引になります</span></p>` : "";
    box.innerHTML = `<section class="panel"><h2>会員プラン　月額${yen(PLAN.m)}で全講座見放題</h2>${ended}<p style="margin:-4px 0 4px">ログイン中は <b>${esc(A.user.email)}</b></p>${affNote || refNote}${bookBox}<p id="pl-msg" role="status" style="font-size:13px;margin:8px 0 0"></p></section>` + cards + terms;
    if (qs.get("done") === "1") $$("[data-plan]").forEach(x => x.disabled = true);   // お支払いの確認を待つあいだは、二重に申し込めないようにする
    $$("[data-plan]").forEach(b => b.onclick = async () => {
      $$("[data-plan]").forEach(x => x.disabled = true); say("Stripe のお支払いの画面を開いています…");
      const code = (($("#pl-code") || {}).value || "").trim().toUpperCase(), aff = DB.affCode ? DB.affCode() : "";
      try { const d = await call("stripe-checkout", {course: "sdb", plan: "monthly", back, ref: refCode(), code, aff}); location.href = d.url; }
      catch(e) { say(e.message === "already" ? "すでに会員です。ページを読み直してください。" : e.message === "code" ? "特典コードが違うか、使えない申し込みです（初めての方だけ使えます）。コードを消して申し込むこともできます。" : "開けませんでした。時間をおいて、もう一度お試しください。", true); $$("[data-plan]").forEach(x => x.disabled = false); }
    });
  }

  // お支払いのあと：Stripe からの知らせが届くまで、少し待って読み直す
  if (qs.get("done") === "1") {
    // 20秒たっても確かめられないときは、二重に申し込まないよう案内する（2026-12-14）
    let n = 0; const tick = async () => { await render(); if ($("#pl-portal")) return; if (++n < 8) { say("お支払いを確かめています。少しお待ちください…"); setTimeout(tick, 2500); } else { $$("[data-plan]").forEach(x => x.disabled = true); say("お支払いの確認に時間がかかっています。もう一度申し込まずに、数分たってからこのページを読み直してください。それでも会員にならないときは、お問い合わせからご連絡ください。", true); } };
    (A ? A.ready : Promise.resolve()).then(tick);
  } else {
    (A ? A.ready : Promise.resolve()).then(render);
    if (qs.get("cancel") === "1") setTimeout(() => say("お申し込みは完了していません。"), 1200);
  }
  if (A) A.onChange(() => render());
}

// ---- 法人の受講者（担当者の画面）。supabase/org.sql
function pageOrg(){
  const A = window.S2D.auth, box = $("#g-body"), esc = t => String(t == null ? "" : t).replace(/[<>&"]/g, "");
  const day = s => { const d = new Date(s); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`; };
  const NAMES = {sdb: "検定対策講座", marketer: "ビジネス活用講座", analysis: "解析エンジニア講座"};
  const MSG = {ok: "足しました。", pending: "足しました。この方が同じメールアドレスで初めてログインしたときに、会員になります。", full: "席がいっぱいです。席を増やすときは、お問い合わせからご連絡ください。", already: "すでに登録されています。", bad_email: "メールアドレスの形を確かめてください。", not_admin: "この法人の担当者として登録されていません。"};
  const total = O && O.chapters ? O.chapters.reduce((a, c) => a + (c.steps || []).filter(x => x.kind !== "test").length, 0) : 0;
  async function render(){
    if (!A || !A.user) { box.innerHTML = `<section class="panel"><h2>法人の受講者</h2><p>法人ライセンスの担当者の方は、お申し込みのときのメールアドレスでログインしてください。</p><a class="btn gold" href="${ROOT}login/?next=my/org/">ログインする</a></section>`; return; }
    const sb = await A.client();
    const {data: orgs, error} = await sb.rpc("org_mine");
    if (error || !orgs || !orgs.length) { box.innerHTML = `<section class="panel"><h2>法人の受講者</h2><p>このメールアドレス（${esc(A.user.email)}）は、法人ライセンスの担当者として登録されていません。法人でのお申し込みは<a href="${ROOT}business/">法人の方へ</a>からどうぞ。</p></section>`; return; }
    let html = "";
    for (const o of orgs) {
      const {data: rows} = await sb.rpc("org_progress", {p_org: o.id});
      html += `<section class="panel"><h2>${esc(o.name)}（${NAMES[o.course] || esc(o.course)}）</h2>
        <p style="margin:-4px 0 12px;font-size:13.5px">席 <b>${o.used}</b> / ${o.seats}　期限 ${day(o.ends_at)}</p>
        <div class="row" style="gap:8px;flex-wrap:wrap"><input type="email" id="og-e-${o.id}" placeholder="受講者のメールアドレス" style="flex:1;min-width:220px"><button class="btn gold" data-add="${o.id}" type="button">受講者を足す</button></div>
        <p id="og-m-${o.id}" role="status" style="font-size:13px;margin:8px 0 12px"></p>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>メールアドレス</th><th>状態</th><th class="r">終えたステップ</th><th>最後に学んだ日</th><th class="r">模擬試験の最高</th><th></th></tr></thead><tbody>
        ${(rows || []).map(r => `<tr><td>${esc(r.email)}</td><td>${r.joined ? "受講中" : "ログイン待ち"}</td><td class="r num">${r.steps}${total && o.course === "sdb" ? " / " + total : ""}</td><td>${r.last_day ? esc(r.last_day) : "―"}</td><td class="r num">${r.best_mock != null ? r.best_mock + "問" : "―"}</td>
          <td class="r"><button class="btn small line" data-rm="${o.id}" data-email="${esc(r.email)}" type="button">外す</button></td></tr>`).join("") || `<tr><td colspan="6" style="color:var(--muted)">まだ受講者がいません。上から足してください。</td></tr>`}
        </tbody></table></div>
        <p style="font-size:12.5px;color:var(--muted);margin:10px 0 0">見られるのは、終えたステップの数・最後に学んだ日・模擬試験の最高点だけです。解答やノートの中身は見られません。受講者の学習ページにも、担当者が進み具合を見られることを表示しています。外すと、その方は法人の会員でなくなります（学習の記録は本人に残ります）。</p></section>`;
    }
    box.innerHTML = html;
    $$("[data-add]").forEach(b => b.onclick = async () => {
      const id = +b.dataset.add, e = $("#og-e-" + id).value.trim(); if (!e) return;
      b.disabled = true; const {data, error} = await sb.rpc("org_add", {p_org: id, p_email: e}); b.disabled = false;
      const m = error ? "足せませんでした。時間をおいてもう一度お試しください。" : (MSG[data] || data);
      if (!error && (data === "ok" || data === "pending")) await render();
      const p = $("#og-m-" + id); if (p) p.textContent = m;
    });
    $$("[data-rm]").forEach(b => b.onclick = async () => {
      if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "本当に外す"; return; }
      b.disabled = true; const {error} = await sb.rpc("org_remove", {p_org: +b.dataset.rm, p_email: b.dataset.email});
      if (error) { b.disabled = false; toast("外せませんでした"); return; }
      await render(); toast("外しました");
    });
  }
  (A ? A.ready : Promise.resolve()).then(render);
  if (A) A.onChange(() => render());
}

// ---- 独自資格の講座のホーム（my/marketer/、my/analysis/）。無料のサンプルの進み具合を出す
function pageCert(){
  const el = $("#ch-sample"); if (!el) return;
  const key = "sdb-cert-" + el.dataset.cert + "-sample";
  const ans = el.dataset.answers.split(",").map(Number);
  const paint = () => {
    const rec = DB.get(key, null) || {answers: {}};
    const done = Object.keys(rec.answers || {}).length, ok = ans.filter((a, i) => rec.answers[i] === a).length;
    el.innerHTML = done ? `<p style="margin:0 0 6px">答えた問題 <b>${done}</b> / ${ans.length}問、正解 <b>${ok}</b>問${done === ans.length ? `（正答率 ${Math.round(ok / ans.length * 100)}%）` : ""}</p><div class="bar"><i style="width:${Math.round(done / ans.length * 100)}%"></i></div>`
      : `<p style="margin:0;color:var(--muted)">まだ解いていません。全${ans.length}問。答えるとすぐに正解と解説が出ます。</p>`;
  };
  paint();
  if (DB.onChange) DB.onChange(k => { if (k === key) paint(); });
}

// ---------------------------------------------------------------- 宇宙業界の仕事入門（無料。my/career/）
// 目次は course/career/course.js、記録は学習画面（learn/career/）と同じキー（scripts/career_intro.py の STORAGE_KEY）
function pageCareer(){
  const box = $("#career-steps"); if (!box || !window.COURSE) return;
  const key = box.dataset.key, C = window.COURSE.chapters[0];
  const go = (sid) => ROOT + "learn/career/#ch01" + (sid ? "/" + sid : "");
  const paint = () => {
    const st = DB.get(key, {}) || {}, done = st.done || {};
    const ids = C.sections.map((_, i) => "s" + (i + 1));
    const n = ids.filter(id => done[id]).length, pct = Math.round(n / ids.length * 100);
    const cur = st.cur !== undefined && ids[st.cur] && (n || st.cur) ? ids[st.cur] : null;
    const btn = n === ids.length ? `<a class="btn line" href="${go("s1")}">はじめから見直す</a>`
      : cur ? `<a class="btn gold" href="${go(cur)}">続きから　ステップ${ids.indexOf(cur) + 1}</a>`
      : `<a class="btn gold" href="${go("s1")}">ステップ1から始める</a>`;
    box.innerHTML = `<p style="margin:0 0 12px;font-size:14px;color:var(--muted)">全${ids.length}ステップ　進み具合 <b>${pct}%</b>${n === ids.length ? "　すべて終えました" : ""}</p>
      <p style="margin:0 0 12px">${btn}</p>
      <ol class="cert-chs">${C.sections.map((t, i) => { const ok = !!done[ids[i]];
        return `<li><a href="${go(ids[i])}"><span class="no">ステップ${i + 1}</span><b>${esc(t)}</b>
          <span class="bar"><i style="width:${ok ? 100 : 0}%"></i></span><span class="pct">${ok ? "済" : "約" + ((C.minutes || [])[i] || 10) + "分"}</span></a></li>`; }).join("")}</ol>`;
  };
  paint();
  if (DB.onChange) DB.onChange(k => { if (k === key) paint(); });
}

({top:pageTop, flow:pageFlow, course:pageCourse, cert:pageCert, career:pageCareer, summary:pageSummary, review:pageReview, search:pageSearch, note:pageNote,
  sticky:pageSticky, challenge:pageChallenge, notice:pageNotice, settings:pageSettings, plan:pagePlan, org:pageOrg}[PAGE] || (() => {}))();
// スマホでメニューを開いたあと、リンクを押したら閉じる
$$(".m-side a").forEach(a => a.addEventListener("click", () => document.body.classList.remove("side-open")));
document.addEventListener("keydown", e => { if (e.key === "Escape") document.body.classList.remove("side-open"); });
})();
