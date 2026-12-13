// 独自資格の本試験の専用ページ（exam/room/）。日程を決めた一斉受験（2026-12-12）。ログインは要らない
// 入り方：試験の2日前にメールで届く「受験コード」（1人ずつ・1回ずつ。exam_issue_codes）を入れる。?code= でも入れる
// 流れ：コード → 受験の決まりに同意 → 試験を始める（全画面にできる端末は全画面。時間が動く）→ 問題 → 提出。カメラ・本人写真は使わない
// ・スマホでも受けられる。iPhone など全画面にできない端末は、ほかのアプリやタブへの切り替えだけを記録する
// ・画面に受験番号を薄く透かしで出す（スクリーンショットで問題が流れたときに、だれのものか分かる）
// ・関数はすべて受験コード（p_code）で呼ぶ（supabase/exam_live.sql）。問題は exam_questions() から {id, subject, q, choices:[{t}]} で受け取る（正解は来ない）。答えは表示した選択肢の番号で exam_answer() に1問ずつ送る
// ・タブの切り替え（画面を離れた）・全画面の解除・コピーは exam_event() に送る（回数と時刻）。受験者には「操作の記録を取る」と事実どおりに伝える
// ・採点はサーバー（exam_finish）。点数はこの画面に出さない
// ・ブラウザの確認ダイアログ（alert/confirm）は使わない。見直しの印は、この端末の中だけに覚える（S2D.store）
(function(){
const $ = s => document.querySelector(s);
const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]));
const ROOT = document.body.dataset.root || "./";
const A = () => window.S2D && S2D.auth;
const KANA = ["ア", "イ", "ウ", "エ", "オ", "カ"];

const st = {sb: null, code: "", room: null, endsAt: 0, items: [], answers: {}, marks: {}, cur: 0,
  clock: null, done: false, sending: 0};

async function rpc(fn, args){
  const {data, error} = await st.sb.rpc(fn, args);
  if (error) { const e = new Error(error.message || fn); e.code = error.message; throw e; }
  return data;
}
function view(html){ const b = $("#take"); b.innerHTML = html; b.scrollIntoView({block: "start"}); }
function msg(t){ view(`<section class="panel"><p>${t}</p><p><a class="btn line" href="./">受験コードの入力へ戻る</a></p></section>`); }
const fmt = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}分${String(s % 60).padStart(2, "0")}秒`; };
const marksKey = () => `sdb-exam-marks-${st.code}`;
const normCode = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const showCode = c => c.replace(/(.{4})(?=.)/g, "$1-");
const canFs = () => !!(document.fullscreenEnabled && document.documentElement.requestFullscreen);

// ---------------------------------------------------------------- はじめ
async function init(){
  if (!$("#take")) return;
  st.sb = await A().client();
  const q = new URLSearchParams(location.search).get("code");
  if (q) { history.replaceState(null, "", location.pathname); return enter(q); }
  codeForm();
}

function codeForm(note){
  view(`<section class="panel take-code"><h2>受験コードを入れてください</h2>
    <p>試験の2日前に、お申し込みのメールアドレスへ「受験コード」（12文字）をお送りしています。コードはお一人ずつ、この回だけ使えます。ほかの人に教えないでください。</p>
    <form id="t-code-form"><label>受験コード<input id="t-code" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text" placeholder="例：ABCD-2345-EFGH" maxlength="20"></label>
      <p><button class="btn gold" type="submit">入る</button> <span class="t-note" id="t-code-note">${note || ""}</span></p></form>
    <p class="t-note">メールが届かないときは、迷惑メールのフォルダもご確認のうえ、<a href="${ROOT}contact/?kind=cert">お問い合わせ</a>ください。</p></section>`);
  $("#t-code-form").onsubmit = e => { e.preventDefault(); enter($("#t-code").value); };
}

async function enter(raw){
  const code = normCode(raw);
  if (code.length < 8) return codeForm("コードの文字数が足りません。");
  let room;
  try { room = await rpc("exam_room", {p_code: code}); }
  catch(e) { return codeForm("コードが見つかりません。メールのコードをそのまま入れてください（ハイフンはあってもなくてもかまいません）。"); }
  st.code = code; st.room = room; st.round = room;
  if (room.state === "finished") return msg("この試験は提出済みです。結果は、受験期間が終わってから14日以内に、学習ページとメールでお知らせします。");
  if (room.state === "before") return msg(`試験はまだ始まっていません。${room.starts_at ? new Date(room.starts_at).toLocaleString("ja-JP", {month: "long", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit"}) + "から受けられます。" : "日時は決まりしだいお知らせします。"}このページを開いたままお待ちいただくか、時間になったら開き直してください。`);
  if (room.state === "after") return msg("この回の受験の受付は終わりました。");
  intro(room.state === "started");
}

function intro(resume){
  const r = st.round;
  view(`<section class="panel take-intro"><p class="t-eyebrow">受験番号 ${esc(st.room.exam_no || "")}</p><h2>${esc(r.title || "")}</h2>
    ${resume ? `<p class="ok-note">受験の途中です。続きから受けられます。時間は止まっていません。</p>` : ""}
    <dl class="kv"><dt>問題</dt><dd>${esc(r.n_items || "")}問（4択）</dd><dt>時間</dt><dd>${esc(r.minutes || "")}分。始めると止められません</dd>
      <dt>受ける場所</dt><dd>ひとりで静かな場所。パソコンでもスマートフォンでも受けられます（画面の大きいパソコンをおすすめします）</dd>
      <dt>始める時刻</dt><dd>${r.starts_at ? new Date(r.starts_at).toLocaleString("ja-JP", {month: "long", day: "numeric", hour: "2-digit", minute: "2-digit"}) + "から" : ""}${r.ends_at ? new Date(r.ends_at).toLocaleTimeString("ja-JP", {hour: "2-digit", minute: "2-digit"}) + "までに始めてください" : ""}</dd>
      <dt>用意するもの</dt><dd>パソコンかスマートフォンと、安定したインターネット。途中で通信が切れても、このページを開き直してコードを入れれば、続きから受けられます（時間は止まりません）</dd></dl>
    <h3>受験の決まり</h3>
    <ul class="take-rules">
      <li>本人が、ひとりで受けてください。代わりの人による受験は禁止です</li>
      <li>生成AI、チャット、検索、ほかのWebサイト、本やノート、ほかの人の助けは使えません</li>
      <li>不正防止のため、試験のあいだの操作（ほかのタブやアプリへの切り替え、全画面の解除、コピー）と、答えた時刻を記録します。記録は合否の確認にだけ使います</li>
      <li>画面には、受験番号を薄く表示します。問題の画面を撮影したり、外に出したりしないでください</li>
      <li>問題を書き写す、撮影する、外に出すことは禁止です</li>
      <li>決まりに反したと分かったときは、合否を取り消し、1年間は受験できません</li>
    </ul>
    <label class="check"><input type="checkbox" id="t-agree"> <span>決まりを読み、同意します</span></label>
    <p><button class="btn gold" type="button" id="t-start" disabled>${resume ? "続きから受ける" : "試験を始める"}</button></p>
    <p class="t-note">「試験を始める」を押すと時間が動き始めます（パソコンでは全画面になります）。</p></section>`);
  $("#t-agree").onchange = () => { $("#t-start").disabled = !$("#t-agree").checked; };
  $("#t-start").onclick = () => start(resume);
}

// ---------------------------------------------------------------- 始める
async function start(resume){
  $("#t-start").disabled = true;
  if (canFs()) { try { await document.documentElement.requestFullscreen(); } catch(e) {} }
  try {
    const r = ((await rpc("exam_start", {p_code: st.code})) || [])[0];
    st.endsAt = Date.parse(r.ends_at);
    const q = await rpc("exam_questions", {p_code: st.code});
    st.items = q.items || []; st.answers = q.answers || {}; st.endsAt = Date.parse(q.ends_at);
    st.marks = S2D.store.get(marksKey(), {}) || {};
  } catch(e) {
    const m = String(e.code || e.message || "");
    return msg(m.includes("window") ? "受験期間の外のため、始められません。" : m.includes("finished") ? "この試験は提出済みです。" : "試験を始められませんでした。通信を確かめ、開き直してください。続くときはお問い合わせください。");
  }
  watch();
  exam();
}

// ---------------------------------------------------------------- 試験中の記録
function watch(){
  const last = {};
  const ev = k => {   // 同じ操作で2つの知らせが続けて来ることがある（タブの切り替え＝visibilitychange と blur）ので、2秒以内は1回と数える
    const now = Date.now(); if (st.done || now - (last[k] || 0) < 2000) return; last[k] = now;
    rpc("exam_event", {p_code: st.code, p_kind: k}).catch(() => {});
  };
  document.addEventListener("visibilitychange", () => { if (document.hidden) ev("blur"); });
  window.addEventListener("blur", () => ev("blur"));
  if (canFs()) document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && !st.done) { ev("fullscreen_exit"); showFsNote(true); } else showFsNote(false); });
  window.addEventListener("pagehide", () => ev("blur"));
  document.addEventListener("copy", e => { if (!st.done) { e.preventDefault(); ev("copy"); } });
  document.addEventListener("contextmenu", e => { if (!st.done) e.preventDefault(); });
  window.addEventListener("beforeunload", e => { if (!st.done) { e.preventDefault(); e.returnValue = ""; } });
  st.clock = setInterval(tick, 1000);
}
function showFsNote(on){
  let n = $("#t-fs"); if (!n) return;
  n.hidden = !on;
}
function tick(){
  const left = (st.endsAt - Date.now()) / 1000;
  document.querySelectorAll("#t-left").forEach(x => { x.textContent = fmt(left); x.classList.toggle("warn", left < 300); });
  if (left <= 0 && !st.done) finish(true);
}

// ---------------------------------------------------------------- 問題
function exam(){
  view(`<div class="take-exam">
    <div class="take-bar"><b>${esc(st.round.title || "")}</b><span>残り <b id="t-left"></b></span><span id="t-count"></span>
      <button class="btn line small" type="button" id="t-list-btn">問題の一覧</button></div>
    <p id="t-fs" class="take-fs" hidden>全画面が解除されました。解除した回数は記録されます。<button class="btn small" type="button" id="t-fs-btn">全画面に戻す</button></p>
    <div id="t-q"></div>
    <div class="take-nav"><button class="btn line" type="button" id="t-prev">前の問題</button>
      <label class="check"><input type="checkbox" id="t-mark"> <span>あとで見直す</span></label>
      <button class="btn line" type="button" id="t-next">次の問題</button></div>
    <div id="t-list" class="take-list" hidden></div>
    <p style="text-align:right"><button class="btn gold" type="button" id="t-submit">提出する</button></p></div>`);
  $("#t-prev").onclick = () => go(st.cur - 1);
  $("#t-next").onclick = () => go(st.cur + 1);
  $("#t-mark").onchange = e => { const id = st.items[st.cur].id; if (e.target.checked) st.marks[id] = 1; else delete st.marks[id]; S2D.store.set(marksKey(), st.marks); count(); };
  $("#t-list-btn").onclick = () => { const l = $("#t-list"); l.hidden = !l.hidden; if (!l.hidden) list(); };
  $("#t-fs-btn").onclick = () => document.documentElement.requestFullscreen().catch(() => {});
  $("#t-submit").onclick = confirmSubmit;
  showFsNote(canFs() && !document.fullscreenElement);
  const wm = document.createElement("div"); wm.className = "take-wm"; wm.setAttribute("aria-hidden", "true");
  wm.textContent = Array(60).fill(st.room.exam_no || "").join("　"); document.body.appendChild(wm);
  go(0); tick();
}
function go(i){
  if (i < 0 || i >= st.items.length) return;
  st.cur = i;
  const it = st.items[i], a = st.answers[it.id];
  $("#t-q").innerHTML = `<section class="panel take-q"><p class="t-eyebrow">問${i + 1} / ${st.items.length}</p>
    <p class="take-stem">${esc(it.q)}</p>
    <div class="take-choices" role="radiogroup">${it.choices.map((c, k) => `<button type="button" role="radio" aria-checked="${a === k}" data-k="${k}" class="take-choice${a === k ? " on" : ""}"><b>${KANA[k]}</b><span>${esc(c.t)}</span></button>`).join("")}</div>
    <p class="t-note" id="t-save"></p></section>`;
  $("#t-q").querySelectorAll(".take-choice").forEach(b => b.onclick = () => answer(it.id, Number(b.dataset.k)));
  $("#t-mark").checked = !!st.marks[it.id];
  $("#t-prev").disabled = i === 0; $("#t-next").disabled = i === st.items.length - 1;
  count();
}
async function answer(id, k){
  const prev = st.answers[id];
  const next = prev === k ? null : k;      // 同じ選択肢をもう一度押すと取り消し
  if (next === null) delete st.answers[id]; else st.answers[id] = next;
  go(st.cur);
  st.sending++; $("#t-save").textContent = "保存しています…";
  let ok = false;
  for (let n = 0; n < 3 && !ok; n++) { try { ok = await rpc("exam_answer", {p_code: st.code, p_item: id, p_idx: next}); } catch(e) { await new Promise(r => setTimeout(r, 1000 * (n + 1))); } }
  st.sending--;
  const s = $("#t-save"); if (s) s.textContent = ok ? "保存しました" : "保存できませんでした。通信を確かめ、もう一度選んでください。";
}
function count(){
  const n = Object.keys(st.answers).length, m = Object.keys(st.marks).length;
  const c = $("#t-count"); if (c) c.textContent = `答えた ${n} / ${st.items.length}　見直し ${m}`;
}
function list(){
  $("#t-list").innerHTML = st.items.map((it, i) => `<button type="button" data-i="${i}" class="${st.answers[it.id] != null ? "ans" : ""}${st.marks[it.id] ? " mark" : ""}${i === st.cur ? " cur" : ""}">${i + 1}</button>`).join("")
    + `<p class="t-note">色つき＝答えた　印＝あとで見直す</p>`;
  $("#t-list").querySelectorAll("button").forEach(b => b.onclick = () => { go(Number(b.dataset.i)); $("#t-list").hidden = true; });
}
function confirmSubmit(){
  const left = st.items.length - Object.keys(st.answers).length;
  $("#t-q").insertAdjacentHTML("afterbegin", `<div class="take-confirm" id="t-conf"><p><b>提出しますか。</b>提出すると、答えを直せません。${left ? `まだ答えていない問題が ${left} 問あります。` : ""}</p>
    <p><button class="btn gold" type="button" id="t-yes">提出する</button> <button class="btn line" type="button" id="t-no">試験に戻る</button></p></div>`);
  $("#t-yes").onclick = () => finish(false);
  $("#t-no").onclick = () => $("#t-conf").remove();
}

// ---------------------------------------------------------------- 提出
async function finish(timeUp){
  if (st.done) return; st.done = true;
  clearInterval(st.clock);
  for (let n = 0; n < 20 && st.sending; n++) await new Promise(r => setTimeout(r, 250));
  let ok = false;
  for (let n = 0; n < 3 && !ok; n++) { try { await rpc("exam_finish", {p_code: st.code}); ok = true; } catch(e) { await new Promise(r => setTimeout(r, 1500)); } }
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  document.querySelectorAll(".take-wm").forEach(x => x.remove());
  S2D.store.remove && S2D.store.remove(marksKey());
  view(`<section class="panel"><h2>${timeUp ? "時間になりました" : "提出しました"}</h2>
    <p>${ok ? "答えを受け付けました。" : "通信が不安定なため提出の確認がとれませんでしたが、それまでの答えは1問ずつ保存されています。時間切れのあとに運営がまとめて採点します。"}</p>
    <p>結果は、受験期間が終わってから14日以内に、学習ページとメールでお知らせします。点数の内訳と問題ごとの正誤はお知らせしません。</p>
    <p>受験の内容（問題文）は、だれにも話したり書いたりしないでください。</p>
    <p><a class="btn line" href="${ROOT}feedback/?from=exam-room">受験のご感想を送る</a></p></section>`);
}

document.addEventListener("DOMContentLoaded", init);
if (document.readyState !== "loading") init();
})();
