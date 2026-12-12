// 独自資格の本試験を受ける画面（my/exams/take/?entry=<申し込みの id>）。監視は自前の録画型（2026-12-12）
// 流れ：受験の決まりに同意 → カメラと全画面を確かめる → 試験を始める（時間が動く）→ 本人確認の写真 → 問題 → 提出
// ・問題は exam_questions() から {id, subject, q, choices:[{t}]} で受け取る（正解は来ない）。答えは表示した選択肢の番号で exam_answer() に1問ずつ送る
// ・タブの切り替え・全画面の解除・コピーは exam_event() に回数だけ送る。カメラの静止画は30秒ごとに Storage の exam-proctor/<本人>/<受験>/ に置く
// ・採点はサーバー（exam_finish）。点数はこの画面に出さない
// ・ブラウザの確認ダイアログ（alert/confirm）は使わない。見直しの印は、この端末の中だけに覚える（S2D.store）
(function(){
const $ = s => document.querySelector(s);
const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]));
const ROOT = document.body.dataset.root || "./";
const A = () => window.S2D && S2D.auth;
const KANA = ["ア", "イ", "ウ", "エ", "オ", "カ"];
const SHOT_SEC = 30;

const st = {sb: null, user: null, entry: null, round: null, sitting: null, endsAt: 0, items: [], answers: {}, marks: {}, cur: 0,
  stream: null, shotTimer: null, clock: null, done: false, sending: 0};

async function rpc(fn, args){
  const {data, error} = await st.sb.rpc(fn, args);
  if (error) { const e = new Error(error.message || fn); e.code = error.message; throw e; }
  return data;
}
function view(html){ const b = $("#take"); b.innerHTML = html; b.scrollIntoView({block: "start"}); }
function msg(t){ view(`<section class="panel"><p>${t}</p><p><a class="btn line" href="${ROOT}my/exams/">申し込みの一覧へ</a></p></section>`); }
const fmt = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}分${String(s % 60).padStart(2, "0")}秒`; };
const marksKey = () => `sdb-exam-marks-${st.sitting}`;

// ---------------------------------------------------------------- はじめ
async function init(){
  if (!$("#take")) return;
  const entryId = new URLSearchParams(location.search).get("entry") || "";
  await A().ready;
  if (!A().user) return msg(`受験するには、申し込みのときと同じメールアドレスでログインしてください。<br><a class="btn gold" href="${ROOT}login/?next=${encodeURIComponent("my/exams/take/?entry=" + entryId)}">ログインする</a>`);
  st.sb = await A().client(); st.user = A().user;
  const {data: es} = await st.sb.from("exam_entries").select("*").eq("id", entryId);
  st.entry = (es || [])[0];
  if (!st.entry) return msg("申し込みが見つかりません。申し込みの一覧から開き直してください。");
  const {data: rs} = await st.sb.from("exam_rounds").select("*").eq("id", st.entry.round_id);
  st.round = (rs || [])[0] || {};
  let mine = null;
  try { mine = ((await rpc("exam_my_sitting", {p_entry: st.entry.id})) || [])[0] || null; } catch(e) {}
  if (mine && mine.finished_at) return msg("この試験は提出済みです。結果は、受験期間が終わってから14日以内に学習ページとメールでお知らせします。");
  if (!mine && st.entry.status !== "paid") return msg("この申し込みでは、いま受験できません（お支払いの確認がまだか、受験済みです）。");
  const now = Date.now(), s = st.round.starts_at && Date.parse(st.round.starts_at), e = st.round.ends_at && Date.parse(st.round.ends_at);
  if (!mine && (!s || now < s)) return msg(`受験期間はまだ始まっていません。${esc(st.round.window_text || "")}`);
  if (!mine && now > e) return msg("受験期間は終わりました。");
  intro(!!mine);
}

function intro(resume){
  const r = st.round;
  view(`<section class="panel take-intro"><p class="t-eyebrow">受験番号 ${esc(st.entry.exam_no || "")}</p><h2>${esc(r.title || "")}</h2>
    ${resume ? `<p class="ok-note">受験の途中です。続きから受けられます。時間は止まっていません。</p>` : ""}
    <dl class="kv"><dt>問題</dt><dd>${esc(r.n_items || "")}問（4択）</dd><dt>時間</dt><dd>${esc(r.minutes || "")}分。始めると止められません</dd>
      <dt>受ける場所</dt><dd>ひとりで静かな部屋。パソコンで受けてください（スマートフォンでは受けられません）</dd>
      <dt>用意するもの</dt><dd>顔写真の付いた本人確認書類、カメラの付いたパソコン、安定したインターネット</dd></dl>
    <h3>受験の決まり</h3>
    <ul class="take-rules">
      <li>本人が、ひとりで受けてください。代わりの人による受験は禁止です</li>
      <li>試験のあいだ、カメラの静止画を30秒ごとに記録します。顔が映る位置に座ってください</li>
      <li>生成AI、チャット、検索、ほかのWebサイト、本やノート、ほかの人の助けは使えません</li>
      <li>画面は全画面で使います。タブの切り替え、全画面の解除、コピーは記録されます</li>
      <li>問題を書き写す、撮影する、外に出すことは禁止です</li>
      <li>決まりに反したと分かったときは、合否を取り消し、1年間は受験できません</li>
      <li>本人確認の写真とカメラの記録は、受験期間の終わりから90日で消します</li>
    </ul>
    <label class="check"><input type="checkbox" id="t-agree"> <span>決まりを読み、同意します</span></label>
    <h3>カメラの確認</h3>
    <div class="take-cam"><video id="t-video" autoplay playsinline muted></video><p id="t-cam-note">「カメラを確かめる」を押し、ブラウザの確認で「許可」を選んでください。</p></div>
    <p><button class="btn line" type="button" id="t-cam">カメラを確かめる</button>
       <button class="btn gold" type="button" id="t-start" disabled>${resume ? "続きから受ける" : "試験を始める"}</button></p>
    <p class="t-note">「試験を始める」を押すと全画面になり、時間が動き始めます。</p></section>`);
  const upd = () => { $("#t-start").disabled = !($("#t-agree").checked && st.stream); };
  $("#t-agree").onchange = upd;
  $("#t-cam").onclick = async () => {
    try {
      st.stream = await navigator.mediaDevices.getUserMedia({video: {width: 640, height: 480, facingMode: "user"}, audio: false});
      $("#t-video").srcObject = st.stream;
      $("#t-cam-note").textContent = "カメラが使えます。顔がまん中に映るように座ってください。";
    } catch(e) {
      st.stream = null;
      $("#t-cam-note").innerHTML = "カメラが使えません。ブラウザの設定でカメラを許可し、ページを開き直してください。うまくいかないときは<a href=\"" + ROOT + "contact/?kind=cert\">お問い合わせ</a>へ。";
    }
    upd();
  };
  $("#t-start").onclick = () => start(resume);
}

// ---------------------------------------------------------------- 始める
async function start(resume){
  $("#t-start").disabled = true;
  try { await document.documentElement.requestFullscreen(); } catch(e) {}
  try {
    const r = ((await rpc("exam_start", {p_entry: st.entry.id})) || [])[0];
    st.sitting = r.sitting; st.endsAt = Date.parse(r.ends_at);
    const q = await rpc("exam_questions", {p_sitting: st.sitting});
    st.items = q.items || []; st.answers = q.answers || {}; st.endsAt = Date.parse(q.ends_at);
    st.marks = S2D.store.get(marksKey(), {}) || {};
  } catch(e) {
    const m = String(e.code || e.message || "");
    return msg(m.includes("window") ? "受験期間の外のため、始められません。" : m.includes("finished") ? "この試験は提出済みです。" : "試験を始められませんでした。通信を確かめ、開き直してください。続くときはお問い合わせください。");
  }
  watch();
  if (!resume) await idPhoto(); else exam();
}

function snap(w){
  const v = $("#t-video") || $("#t-cam-hidden");
  if (!v || !v.videoWidth) return Promise.resolve(null);
  const c = document.createElement("canvas"); c.width = w; c.height = Math.round(w * v.videoHeight / v.videoWidth);
  c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, "image/jpeg", w > 400 ? 0.8 : 0.5));
}
async function put(name, blob){
  if (!blob) return null;
  const path = `${st.user.id}/${st.sitting}/${name}.jpg`;
  const {error} = await st.sb.storage.from("exam-proctor").upload(path, blob, {contentType: "image/jpeg"});
  return error ? null : path;
}

function idPhoto(){
  return new Promise(done => {
    view(`<section class="panel"><h2>本人確認の写真</h2>
      <p>顔写真の付いた本人確認書類を顔の横に持ち、顔と書類の両方がカメラに映るようにして「撮る」を押してください。書類の番号は指で隠してかまいません。</p>
      <div class="take-cam big"><video id="t-video" autoplay playsinline muted></video></div>
      <p><button class="btn gold" type="button" id="t-shot">撮る</button> <span id="t-shot-note" class="t-note"></span></p>
      <p class="t-note">時間はすでに動いています。残り <b id="t-left"></b></p></section>`);
    $("#t-video").srcObject = st.stream; tick();
    $("#t-shot").onclick = async () => {
      $("#t-shot").disabled = true; $("#t-shot-note").textContent = "送っています…";
      const path = await put("id-" + Date.now(), await snap(640));
      if (path) { try { await rpc("exam_photo", {p_sitting: st.sitting, p_path: path}); } catch(e) {} }
      else $("#t-shot-note").textContent = "送れませんでしたが、試験は続けられます。";
      done(); exam();
    };
  });
}

// ---------------------------------------------------------------- 試験中の記録
function watch(){
  const ev = k => { if (!st.done) rpc("exam_event", {p_sitting: st.sitting, p_kind: k}).catch(() => {}); };
  document.addEventListener("visibilitychange", () => { if (document.hidden) ev("blur"); });
  window.addEventListener("blur", () => ev("blur"));
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && !st.done) { ev("fullscreen_exit"); showFsNote(true); } else showFsNote(false); });
  document.addEventListener("copy", e => { if (!st.done) { e.preventDefault(); ev("copy"); } });
  document.addEventListener("contextmenu", e => { if (!st.done) e.preventDefault(); });
  window.addEventListener("beforeunload", e => { if (!st.done) { e.preventDefault(); e.returnValue = ""; } });
  // カメラの静止画（小さく、30秒ごと）。カメラが止まったら記録する
  let hidden = document.createElement("video"); hidden.id = "t-cam-hidden"; hidden.muted = true; hidden.playsInline = true; hidden.autoplay = true;
  hidden.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none"; document.body.appendChild(hidden);
  if (st.stream) hidden.srcObject = st.stream;
  st.shotTimer = setInterval(async () => {
    if (st.done) return;
    const live = st.stream && st.stream.getVideoTracks().some(t => t.readyState === "live");
    if (!live) return ev("no_camera");
    await put("t-" + Date.now(), await snap(320));
  }, SHOT_SEC * 1000);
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
    <p id="t-fs" class="take-fs" hidden>全画面が解除されました（記録されます）。<button class="btn small" type="button" id="t-fs-btn">全画面に戻す</button></p>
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
  showFsNote(!document.fullscreenElement);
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
  for (let n = 0; n < 3 && !ok; n++) { try { ok = await rpc("exam_answer", {p_sitting: st.sitting, p_item: id, p_idx: next}); } catch(e) { await new Promise(r => setTimeout(r, 1000 * (n + 1))); } }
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
  clearInterval(st.shotTimer); clearInterval(st.clock);
  for (let n = 0; n < 20 && st.sending; n++) await new Promise(r => setTimeout(r, 250));
  let ok = false;
  for (let n = 0; n < 3 && !ok; n++) { try { await rpc("exam_finish", {p_sitting: st.sitting}); ok = true; } catch(e) { await new Promise(r => setTimeout(r, 1500)); } }
  if (st.stream) st.stream.getTracks().forEach(t => t.stop());
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  S2D.store.remove && S2D.store.remove(marksKey());
  view(`<section class="panel"><h2>${timeUp ? "時間になりました" : "提出しました"}</h2>
    <p>${ok ? "答えを受け付けました。" : "通信が不安定なため提出の確認がとれませんでしたが、それまでの答えは1問ずつ保存されています。時間切れのあとに運営がまとめて採点します。"}</p>
    <p>結果は、受験期間が終わってから14日以内に、学習ページとメールでお知らせします。点数の内訳と問題ごとの正誤はお知らせしません。</p>
    <p>受験の内容（問題文）は、だれにも話したり書いたりしないでください。</p>
    <p><a class="btn line" href="${ROOT}my/exams/">申し込みの一覧へ</a> <a class="btn line" href="${ROOT}feedback/?from=exam-take">受験のご感想を送る</a></p></section>`);
}

document.addEventListener("DOMContentLoaded", init);
if (document.readyState !== "loading") init();
})();
