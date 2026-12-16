// お問い合わせの確認の画面（support/desk/、data-page="support-desk"。2026-12-12）
// 解約・返金・支払い・ログインできない・苦情・情報の削除・法人など、自動では返さない問い合わせの下書きを開いて、直して、送る。
// 確認する人（advisor_staff）だけ。表と関数は supabase/support.sql。下書きは非公開のリポジトリの ops/support/ が作って入れる。
// 「送る」を押すと status が approved になり、1時間以内に ops/support/sync.py がメールで送る。
(function(){
  if (document.body.dataset.page !== "support-desk") return;
  const ROOT = document.body.dataset.root || "./";
  const A = window.S2D && window.S2D.auth;
  const $ = s => document.querySelector(s);
  const esc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const when = s => { const d = new Date(s); return `${d.getMonth() + 1}月${d.getDate()}日 ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const KIND = {howto: "使い方", content: "講座の内容", error: "誤りのご指摘", login: "ログイン", cancel: "解約・プラン", billing: "支払い・返金",
                paperwork: "見積書・領収書", complaint: "ご不満・苦情", privacy: "情報の削除・開示", business: "法人・研修", cert: "独自資格",
                media: "取材・掲載", other: "その他"};
  const DAYS = 2, WD = "日月火水木金土";
  function due(s){ const d = new Date(s); let n = 0; while (n < DAYS) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) n++; } d.setHours(23, 59, 0, 0); return d; }
  const dueLabel = d => `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`;
  function fmt(text){
    const out = []; let ul = false;
    for (const raw of String(text || "").split("\n")) {
      let t = esc(raw.trim()).replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>').replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
      if (/^(- |・)/.test(t)) { if (!ul) { out.push("<ul>"); ul = true; } out.push("<li>" + t.replace(/^(- |・)/, "") + "</li>"); continue; }
      if (ul) { out.push("</ul>"); ul = false; }
      if (/^#{2,3} /.test(t)) out.push("<h4>" + t.replace(/^#+ /, "") + "</h4>"); else if (t) out.push("<p>" + t + "</p>");
    }
    if (ul) out.push("</ul>");
    return out.join("");
  }
  async function rpc(fn, args){ const {data, error} = await (await A.client()).rpc(fn, args || {}); if (error) throw new Error(error.message || "error"); return data; }

  const box = $("#desk"), qs = new URLSearchParams(location.search);
  let items = [], cur = null, tab = "ready", saveTimer = null, armed = false;
  const say = (t, bad) => { const p = $("#d-msg"); if (p) { p.textContent = t; p.style.color = bad ? "var(--ng)" : ""; } };
  const done = it => ["sent", "auto_sent", "closed", "approved"].includes(it.status);
  const group = it => done(it) ? "sent" : it.route === "auto" ? "auto" : it.draft ? "ready" : "wait";
  const TABS = [["ready", "下書きあり"], ["wait", "下書き待ち"], ["auto", "AI が回答中"], ["sent", "済み"]];
  const STATUS = {approved: "送信待ち（1時間以内に送ります）", sent: "送信済み", auto_sent: "AI が回答済み", closed: "送らずに閉じた"};

  async function load(){ items = await rpc("support_queue") || []; }
  function list(){
    const n = k => items.filter(it => group(it) === k).length;
    const rows = items.filter(it => group(it) === tab).sort((a, b) => tab === "sent" ? b.id - a.id : a.id - b.id);
    return `<div class="desk-tabs" role="tablist">${TABS.map(([k, t]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === tab}">${t}<span>${n(k)}</span></button>`).join("")}</div>
      <div class="desk-list">${rows.map(it => {
        const d = due(it.created_at), late = !done(it) && d < new Date();
        return `<button type="button" class="desk-item${cur && cur.id === it.id ? " on" : ""}" data-id="${it.id}">
          <span class="di-top"><b>#${it.id}　${esc(KIND[it.kind] || it.kind)}</b>${done(it) ? `<span>${esc(STATUS[it.status] || "")}</span>` : `<span class="${late ? "late" : ""}">期限 ${dueLabel(d)}</span>`}</span>
          <span class="di-body">${esc(it.body.slice(0, 70))}</span><span class="di-who">${esc(it.name || "")}${it.org ? "（" + esc(it.org) + "）" : ""}</span></button>`;
      }).join("") || '<p class="desk-empty">ありません</p>'}</div>`;
  }
  function detail(){
    if (!cur) return `<div class="desk-none"><p>左の一覧から問い合わせを選んでください。</p></div>`;
    const fin = done(cur);
    const text = fin ? (cur.reply || cur.edited || cur.draft || "") : (cur.edited != null && cur.edited !== "" ? cur.edited : (cur.draft || ""));
    return `<div class="desk-head"><b>#${cur.id}</b>　${esc(KIND[cur.kind] || cur.kind)}　${esc(cur.name || "")}${cur.org ? "（" + esc(cur.org) + "）" : ""}　${esc(cur.email || "")}　受け取り ${when(cur.created_at)}　${fin ? esc(STATUS[cur.status] || "") : "期限 " + dueLabel(due(cur.created_at))}</div>
      ${cur.reason ? `<p class="soon-note" style="margin:8px 0">確認に回した理由　${esc(cur.reason)}</p>` : ""}
      <div class="adv-msg me"><div class="adv-who">お問い合わせ${cur.page ? `<span>${esc(cur.page)}</span>` : ""}</div><div class="adv-text">${fmt(cur.body)}</div></div>
      ${cur.facts ? `<div class="desk-notes"><div class="adv-who">契約の事実（表から自動で引いたもの）</div>${fmt(cur.facts)}</div>` : ""}
      ${cur.notes ? `<div class="desk-notes"><div class="adv-who">Claude のメモ（顧客には見えません。佐藤さんがする操作もここ）</div>${fmt(cur.notes)}</div>` : ""}
      ${!cur.draft && !fin && cur.route !== "auto" ? `<p class="soon-note">Claude の下書きはまだです（1日3回、9時・13時・18時ごろに作ります）。待たずに書いて送ってもかまいません。</p>` : ""}
      ${cur.route === "auto" && !fin ? `<p class="soon-note">AI が回答を作っている問い合わせです。点検を通らなかったときは「下書きあり」に移ります。ここで先に書いて送ってもかまいません。</p>` : ""}
      <label class="desk-label" for="d-text">${fin ? "送った回答" : "回答（直してから送る。メールの本文になります）"}</label>
      <textarea id="d-text" class="desk-text"${fin ? " readonly" : ""}>${esc(text)}</textarea>
      ${fin ? "" : `<div class="desk-actions"><button type="button" class="btn gold" id="d-send">顧客に送る</button>
        <button type="button" class="btn line" id="d-save">途中を保存</button>
        ${cur.draft ? `<button type="button" class="btn ghost" id="d-reset">Claude の下書きに戻す</button>` : ""}
        <button type="button" class="btn ghost" id="d-close">送らずに閉じる</button>
        <span class="desk-hint">⌘/Ctrl + Enter でも送れます（2回押す）</span></div>`}
      <p id="d-msg" role="status" style="font-size:13px;margin:8px 0 0"></p>
      <details class="desk-preview"><summary>メールでの見え方</summary><div class="adv-msg them"><div class="adv-text" id="d-prev">${fmt(text)}</div></div></details>`;
  }
  function paint(){
    box.innerHTML = `<div class="desk-grid"><aside class="desk-side">${list()}</aside><section class="desk-main" id="d-main">${detail()}</section></div>`;
    box.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { tab = b.dataset.tab; paint(); });
    box.querySelectorAll("[data-id]").forEach(b => b.onclick = () => select(Number(b.dataset.id)));
    const t = $("#d-text"); if (!t || t.readOnly) return;
    t.oninput = () => { $("#d-prev").innerHTML = fmt(t.value); disarm(); clearTimeout(saveTimer); saveTimer = setTimeout(save, 1500); say(""); };
    t.onkeydown = e => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); send(); } };
    $("#d-send").onclick = send;
    $("#d-save").onclick = () => save(true);
    $("#d-close").onclick = close;
    if ($("#d-reset")) $("#d-reset").onclick = () => { t.value = cur.draft || ""; t.oninput(); };
  }
  function disarm(){ armed = false; const b = $("#d-send"); if (b) b.textContent = "顧客に送る"; }
  async function save(loud){
    const t = $("#d-text"); if (!t || !cur) return;
    try { await rpc("support_save", {p_id: cur.id, p_text: t.value}); cur.edited = t.value; say(loud ? "保存しました。" : "自動で保存しました。"); }
    catch(e) { say("保存できませんでした。", true); }
  }
  async function next(doneId, msg){
    await load();
    const n = items.filter(it => group(it) === "ready" && it.id !== doneId).sort((a, b) => a.id - b.id)[0];
    cur = n || items.find(it => it.id === doneId) || null; tab = n ? "ready" : "sent"; armed = false;
    paint(); say(msg + (n ? "次の問い合わせを開きました。" : ""));
  }
  async function send(){
    const t = $("#d-text"), b = $("#d-send"); if (!t || !cur) return;
    if (t.value.trim().length < 1) { say("回答が空です。", true); return; }
    if (!armed) { armed = true; b.textContent = "もう一度押すと送ります"; say(`宛先 ${cur.email} に送ります。本文と、メモにある操作（返金・解約など）を済ませたかを確かめてください。`); return; }
    b.disabled = true; clearTimeout(saveTimer); say("送っています…");
    try { await rpc("support_send", {p_id: cur.id, p_body: t.value}); await next(cur.id, `#${cur.id} を送信の予約に入れました。1時間以内にメールで届きます。`); }
    catch(e) { b.disabled = false; armed = false; b.textContent = "顧客に送る"; say("送れませんでした　" + e.message, true); }
  }
  async function close(){
    if (!cur) return;
    const b = $("#d-close");
    if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "もう一度押すと閉じます（送りません）"; return; }
    try { await rpc("support_close", {p_id: cur.id}); await next(cur.id, `#${cur.id} を送らずに閉じました。`); }
    catch(e) { say("閉じられませんでした　" + e.message, true); }
  }
  async function select(id){
    const t = $("#d-text");
    if (t && !t.readOnly && cur && t.value !== (cur.edited ?? cur.draft ?? "")) await save();
    cur = items.find(it => it.id === id) || null; armed = false;
    if (cur) { tab = group(cur); history.replaceState(null, "", "?id=" + id); }
    paint();
  }
  async function render(){
    if (!A || !A.user) { box.innerHTML = `<section class="panel"><p style="margin:0 0 12px">確認の画面です。ログインしてください。</p><a class="btn gold" href="${ROOT}login/?next=${encodeURIComponent("support/desk/")}">ログインする</a></section>`; return; }
    box.innerHTML = `<section class="panel"><p>読み込んでいます…</p></section>`;
    try { await load(); }
    catch(e) { box.innerHTML = `<section class="panel"><p style="margin:0">読み込めませんでした（${esc(e.message)}）。supabase/support.sql をまだ実行していないか、この画面を使えない人です（ログイン中は ${esc(A.user.email)}）。</p></section>`; return; }
    if (!items.length) {
      let staff = false; try { staff = !!(await rpc("advisor_status")).staff; } catch(e) {}
      if (!staff) { box.innerHTML = `<section class="panel"><p style="margin:0">この画面は、確認する人だけが使えます（ログイン中は ${esc(A.user.email)}）。</p></section>`; return; }
    }
    const want = Number(qs.get("id"));
    cur = items.find(it => it.id === want) || items.filter(it => group(it) === "ready").sort((a, b) => a.id - b.id)[0] || null;
    if (cur) tab = group(cur);
    paint();
  }
  let who;
  (A ? A.ready : Promise.resolve()).then(() => { who = A && A.user ? A.user.id : null; return render(); });
  if (A) A.onChange(u => { const id = u ? u.id : null; if (who !== undefined && id !== who) { who = id; render(); } });
  window.addEventListener("beforeunload", () => { if (saveTimer) save(); });
})();
