// サイトの内容で答える AI チャット（ai/。2026-12-14）。左に会話の履歴、真ん中に会話、下に入力欄。
// 回答は Edge Function ai-chat（Server-Sent Events で少しずつ届く）。会話の履歴と回数は Supabase（supabase/ai.sql）。
// ログインしていない人も画面は使える。送るときに無料の登録（ログイン）へ案内する。会員でなければ3回まで。
(function(){
  const ROOT = document.body.dataset.root || "./";
  const FN = "https://zwzmcagvyjtxgtvegcxn.supabase.co/functions/v1/ai-chat";
  const KEY = "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8";
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
  const auth = () => window.S2D && S2D.auth;
  const log = $("#ai-log"), input = $("#ai-input"), form = $("#ai-form"), send = $("#ai-send"), list = $("#ai-threads");
  const SUGGEST = [
    ["SARと光学衛星の違いは？", "雲や夜でも撮れるのはどちらか、使い分けも教えて"],
    ["回帰日数と再訪間隔の違い", "試験でまちがえやすい点もあわせて"],
    ["検定の勉強の進め方", "サテライトデータビジネス検定に向けて、何から、どの順に学べばいい？"],
    ["宇宙業界への転職", "今の経験は、宇宙業界のどんな仕事につながる？"],
  ];
  let thread = null, busy = false, status = null, ctl = null;

  // ---- 文の整形（見出し・箇条書き・表・太字・出典の番号）。HTML は先にすべてエスケープする
  function inline(s, src){
    return s.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\[(\d{1,2})\]/g, (m, n) => { const x = src && src.find(v => v.n === +n); return x ? `<a class="cite" href="${ROOT}${esc(x.url)}" title="${esc(x.title)}" target="_blank" rel="noopener">${n}</a>` : ""; });
  }
  function md(text, src){
    const lines = esc(text).split("\n"), out = [];
    let list = null, table = null, para = [];
    const flush = () => {
      if (para.length) { out.push("<p>" + para.map(l => inline(l, src)).join("<br>") + "</p>"); para = []; }
      if (list) { out.push(`<${list.t}>` + list.items.map(i => "<li>" + inline(i, src) + "</li>").join("") + `</${list.t}>`); list = null; }
      if (table) { const rows = table.filter(r => !/^\s*\|?\s*:?-{2,}/.test(r)); out.push('<div class="ai-tbl"><table>' + rows.map((r, i) => "<tr>" + r.replace(/^\s*\||\|\s*$/g, "").split("|").map(c => i ? `<td>${inline(c.trim(), src)}</td>` : `<th>${inline(c.trim(), src)}</th>`).join("") + "</tr>").join("") + "</table></div>"); table = null; }
    };
    for (const l of lines) {
      let m;
      if (/^\s*\|.*\|\s*$/.test(l)) { if (!table) { flush(); table = []; } table.push(l); continue; }
      if (table) flush();
      if ((m = l.match(/^\s{0,3}(#{1,4})\s+(.*)$/))) { flush(); out.push(`<h${Math.min(m[1].length + 2, 5)}>${inline(m[2], src)}</h${Math.min(m[1].length + 2, 5)}>`); continue; }
      if ((m = l.match(/^\s*[-*・]\s+(.*)$/))) { if (para.length) flush(); if (!list || list.t !== "ul") { flush(); list = {t: "ul", items: []}; } list.items.push(m[1]); continue; }
      if ((m = l.match(/^\s*\d+[.)．]\s+(.*)$/))) { if (para.length) flush(); if (!list || list.t !== "ol") { flush(); list = {t: "ol", items: []}; } list.items.push(m[1]); continue; }
      if (!l.trim()) { flush(); continue; }
      if (list) flush();
      para.push(l);
    }
    flush();
    return out.join("");
  }

  // ---- 会話の表示
  function scrollDown(force){
    const sc = $("#ai-scroll");
    if (force || sc.scrollHeight - sc.scrollTop - sc.clientHeight < 160) sc.scrollTop = sc.scrollHeight;
  }
  function empty(){
    document.body.classList.add("ai-empty");
    log.innerHTML = `<div class="ai-hello"><div class="ai-mark" aria-hidden="true">${$(".ai-brand svg").outerHTML}</div>
      <h1>衛星データのこと、何でも聞いてください</h1>
      <p>講座・用語集・活用事例など、Satellite to Decision の内容をもとに、出典つきで答えます。</p>
      <div class="ai-chips">${SUGGEST.map(([t, q]) => `<button type="button" class="ai-chip" data-q="${esc(t + "：" + q)}"><b>${esc(t)}</b><span>${esc(q)}</span></button>`).join("")}</div></div>`;
    log.querySelectorAll(".ai-chip").forEach(b => b.onclick = () => { input.value = b.dataset.q; grow(); input.focus(); });
  }
  function addUser(text){
    document.body.classList.remove("ai-empty");
    if (log.querySelector(".ai-hello")) log.innerHTML = "";
    const d = document.createElement("div"); d.className = "ai-msg me";
    d.innerHTML = `<div class="ai-bubble">${esc(text).replace(/\n/g, "<br>")}</div>`;
    log.appendChild(d); scrollDown(true);
  }
  function addBot(){
    const d = document.createElement("div"); d.className = "ai-msg bot";
    d.innerHTML = `<div class="ai-av" aria-hidden="true">${$(".ai-brand svg").outerHTML}</div><div class="ai-body"><div class="ai-text"><span class="ai-dots"><i></i><i></i><i></i></span></div><div class="ai-extra"></div></div>`;
    log.appendChild(d); scrollDown(true);
    return d;
  }
  function extras(d, text, src, locked){
    const used = new Set((text.match(/\[(\d{1,2})\]/g) || []).map(x => +x.slice(1, -1)));
    const shown = (src || []).filter(s => used.has(s.n));
    let h = "";
    if (shown.length) h += `<div class="ai-src"><p>出典</p><ol>${shown.map(s => `<li><a href="${ROOT}${esc(s.url)}" target="_blank" rel="noopener"><span class="n">${s.n}</span><span>${esc(s.title)}</span></a></li>`).join("")}</ol></div>`;
    if (locked && locked.length) h += `<div class="ai-lock"><p>会員の章で詳しく学べます</p>${locked.map(l => `<a href="${ROOT}${esc(l.url)}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg><span>${esc(l.title)}</span></a>`).join("")}</div>`;
    h += `<div class="ai-tools"><button type="button" class="ai-copy" title="回答をコピー"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/></svg><span>コピー</span></button><a class="ai-fb" href="${ROOT}feedback/?from=ai">ご意見を送る</a></div>`;
    const x = d.querySelector(".ai-extra"); x.innerHTML = h;
    const c = x.querySelector(".ai-copy");
    c.onclick = () => { const plain = text.replace(/\s?\[\d{1,2}\]/g, ""); (navigator.clipboard ? navigator.clipboard.writeText(plain) : Promise.reject()).then(() => { c.querySelector("span").textContent = "コピーしました"; setTimeout(() => c.querySelector("span").textContent = "コピー", 1600); }).catch(() => {}); };
  }
  function notice(html, cls){
    const d = document.createElement("div"); d.className = "ai-note " + (cls || "");
    d.innerHTML = html; log.appendChild(d); scrollDown(true); return d;
  }
  const PLAN_NOTE = `<a class="ai-btn gold" href="${ROOT}my/plan/?from=ai">会員プランを見る</a><a class="ai-btn line" href="${ROOT}courses/?from=ai">講座の一覧</a>`;
  function loginCard(q){
    const next = "ai/" + (q ? "?q=" + encodeURIComponent(q.slice(0, 300)) : "");
    notice(`<b>無料の登録をすると、3回まで無料で質問できます。</b><p>メールアドレスに届くリンクか6桁の番号でログインします（パスワードは要りません）。会話の履歴も残ります。</p><a class="ai-btn gold" href="${ROOT}login/?next=${encodeURIComponent(next)}&from=ai">ログインして質問する</a>`, "login");
  }
  function errorCard(code){
    if (code === "quota") return notice(`<b>無料の3回を使い切りました。</b><p>会員プラン（どれかの講座・業界別レポート・有料顧問チャット）の方は、続けて質問できます（1日${status && status.member_daily || 60}回まで）。検定対策講座の会員プランは月額1,480円（税込）です。</p>${PLAN_NOTE}`, "quota");
    if (code === "daily") return notice(`<b>今日の質問の上限に達しました。</b><p>日本時間の0時に戻ります。</p>`, "quota");
    if (code === "crowded") return notice(`<b>いま、無料の質問がとても混み合っています。</b><p>時間をおいてお試しください。会員の方は、いつでも質問できます。</p>${PLAN_NOTE}`, "quota");
    if (code === "busy") return notice(`<b>前の質問に答えている途中です。</b><p>答えが出てから、もう一度送ってください。</p>`);
    if (code === "off") return notice(`<b>ただいま AI の回答を止めています。</b><p><a href="${ROOT}ask/">メールで答える質問の受け口</a>か、<a href="${ROOT}contact/">お問い合わせ</a>をお使いください。</p>`);
    if (code === "refusal") return notice(`<b>この質問には、お答えできませんでした。</b><p>聞き方を変えてお試しください。</p>`);
    return notice(`<b>回答を作れませんでした。</b><p>通信を確かめて、もう一度お試しください。回数には数えていません。</p>`);
  }

  // ---- 残りの回数
  function paintStatus(){
    const el = $("#ai-quota"), acct = $("#ai-acct");
    const a = auth(), u = a && a.user;
    if (!u) { el.textContent = "無料の登録で3回まで質問できます"; acct.innerHTML = `<a class="ai-login" href="${ROOT}login/?next=ai/&from=ai">ログイン・無料の登録</a>`; return; }
    acct.innerHTML = `<span class="ai-who">${esc(u.email || "ログイン中")}</span><span class="ai-plan">${status && status.member ? "会員" : "無料"}</span>`;
    if (!status) { el.textContent = ""; return; }
    if (status.enabled === false) el.textContent = "ただいま回答を止めています";
    else if (status.member) el.textContent = `会員：1日${status.member_daily}回まで（今日 ${status.today} 回）`;
    else el.innerHTML = status.free_left > 0 ? `無料であと <b>${status.free_left}</b> 回質問できます` : `無料の3回を使い切りました。<a href="${ROOT}my/plan/?from=ai">会員プラン</a>で続けられます`;
  }
  async function refreshStatus(){
    const a = auth();
    if (!a || !a.user) { status = null; paintStatus(); return; }
    try { const {data} = await (await a.client()).rpc("ai_status"); status = data || null; } catch(e) { status = null; }
    paintStatus();
  }

  // ---- 履歴
  async function loadThreads(){
    const a = auth();
    if (!a || !a.user) { list.innerHTML = `<p class="ai-side-note">ログインすると、会話の履歴がここに残ります。</p>`; return; }
    try {
      const {data} = await (await a.client()).from("ai_threads").select("id,title,updated_at").order("updated_at", {ascending: false}).limit(60);
      const rows = data || [];
      if (!rows.length) { list.innerHTML = `<p class="ai-side-note">まだ会話はありません。</p>`; return; }
      const day = d => { const x = new Date(d), n = new Date(); const diff = Math.floor((new Date(n.toDateString()) - new Date(x.toDateString())) / 864e5); return diff <= 0 ? "今日" : diff === 1 ? "昨日" : diff < 7 ? "この7日" : diff < 30 ? "この30日" : "それより前"; };
      let last = "", h = "";
      for (const t of rows) {
        const g = day(t.updated_at);
        if (g !== last) { h += `<p class="ai-grp">${g}</p>`; last = g; }
        h += `<div class="ai-th${t.id === thread ? " cur" : ""}"><a href="#${t.id}" data-id="${t.id}">${esc(t.title || "（無題）")}</a><button type="button" class="ai-del" data-id="${t.id}" title="この会話を消す" aria-label="この会話を消す"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button></div>`;
      }
      list.innerHTML = h;
      list.querySelectorAll(".ai-del").forEach(b => b.onclick = async e => {
        e.preventDefault();
        if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.classList.add("sure"); b.title = "もう一度押すと消します"; setTimeout(() => { b.dataset.confirm = ""; b.classList.remove("sure"); }, 3000); return; }
        await (await auth().client()).from("ai_threads").delete().eq("id", b.dataset.id);
        if (b.dataset.id === thread) newChat();
        loadThreads();
      });
    } catch(e) { list.innerHTML = ""; }
  }
  async function openThread(id){
    const a = auth(); if (!a || !a.user || busy) return;
    try {
      const {data} = await (await a.client()).from("ai_messages").select("role,content,sources,locked,status").eq("thread_id", id).order("id");
      if (!data || !data.length) { newChat(); return; }
      thread = id; log.innerHTML = ""; document.body.classList.remove("ai-empty");
      for (const m of data) {
        if (m.role === "user") { addUser(m.content); continue; }
        if (m.status !== "ok") continue;
        const d = addBot(); d.querySelector(".ai-text").innerHTML = md(m.content, m.sources); extras(d, m.content, m.sources, m.locked);
      }
      scrollDown(true);
      list.querySelectorAll(".ai-th").forEach(x => x.classList.toggle("cur", x.querySelector("a").dataset.id === id));
    } catch(e) { newChat(); }
    document.body.classList.remove("ai-side-open");
  }
  function newChat(){
    if (ctl) { try { ctl.abort(); } catch(e) {} }
    thread = null; busy = false; setBusy(false);
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    empty(); list.querySelectorAll(".ai-th").forEach(x => x.classList.remove("cur"));
    document.body.classList.remove("ai-side-open"); input.focus();
  }

  // ---- 送る
  function setBusy(b){
    busy = b; document.body.classList.toggle("ai-busy", b);
    send.setAttribute("aria-label", b ? "回答を止める" : "送る"); send.title = b ? "回答を止める" : "送る";
    send.disabled = !b && !input.value.trim();
  }
  async function ask(q){
    const a = auth();
    if (a && a.ready) await a.ready;
    addUser(q);
    if (!a || !a.user) { loginCard(q); return; }
    if (status && !status.member && status.free_left <= 0) { errorCard("quota"); return; }
    const {data: sess} = await (await a.client()).auth.getSession();
    const token = sess && sess.session && sess.session.access_token;
    if (!token) { loginCard(q); return; }
    const d = addBot(), textEl = d.querySelector(".ai-text");
    setBusy(true);
    let text = "", src = [], locked = [], raf = 0, done = false, failed = "";
    const paint = () => { raf = 0; textEl.innerHTML = md(text, src) + (done ? "" : '<span class="ai-caret"></span>'); scrollDown(); };
    ctl = new AbortController();
    try {
      const res = await fetch(FN, {method: "POST", signal: ctl.signal,
        headers: {Authorization: "Bearer " + token, apikey: KEY, "Content-Type": "application/json"},
        body: JSON.stringify({q, thread_id: thread})});
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        d.remove();
        if (res.status === 401) loginCard(q); else errorCard(j.error || "server");
        if (j.error === "quota") refreshStatus();
        setBusy(false); return;
      }
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const {value, done: end} = await reader.read();
        if (end) break;
        buf += dec.decode(value, {stream: true});
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = (block.match(/^event: (.*)$/m) || [])[1], data = JSON.parse((block.match(/^data: (.*)$/m) || [, "{}"])[1]);
          if (ev === "meta") {
            src = data.sources || []; locked = data.locked || [];
            if (!thread) { thread = data.thread_id; history.replaceState(null, "", "#" + thread); }
            if (status && !data.member && data.free_left != null) { status.free_left = data.free_left; status.free_used = (status.free_limit || 3) - data.free_left; }
            if (status && data.member) status.today = (status.today || 0) + 1;
            paintStatus();
          } else if (ev === "delta") { text += data.t; if (!raf) raf = requestAnimationFrame(paint); }
          else if (ev === "error") failed = data.error || "api";
        }
      }
    } catch(e) { if (e.name !== "AbortError") failed = "api"; }
    done = true; ctl = null;
    if (raf) cancelAnimationFrame(raf);
    if (failed || !text) { d.remove(); errorCard(failed || "api"); refreshStatus(); }
    else { paint(); extras(d, text, src, locked); }
    setBusy(false); loadThreads();
  }

  function grow(){ input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 220) + "px"; send.disabled = !busy && !input.value.trim(); }
  input.addEventListener("input", grow);
  input.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && matchMedia("(pointer:fine)").matches) { e.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener("submit", e => {
    e.preventDefault();
    if (busy) { if (ctl) ctl.abort(); return; }
    const q = input.value.trim();
    if (q.length < 2) return;
    input.value = ""; grow();
    ask(q.slice(0, 2000));
  });
  $("#ai-new").onclick = newChat;
  $("#ai-new2").onclick = newChat;
  $("#ai-menu").onclick = () => document.body.classList.toggle("ai-side-open");
  $(".ai-scrim").onclick = () => document.body.classList.remove("ai-side-open");
  list.addEventListener("click", e => { const a = e.target.closest("a[data-id]"); if (a) { e.preventDefault(); history.replaceState(null, "", "#" + a.dataset.id); openThread(a.dataset.id); } });

  // ---- はじめ
  empty();
  const pre = new URLSearchParams(location.search).get("q");
  if (pre) { input.value = pre.slice(0, 2000); history.replaceState(null, "", location.pathname + location.hash); }
  grow();
  const start = async () => {
    const a = auth();
    if (a && a.ready) await a.ready.catch(() => {});
    paintStatus(); await refreshStatus(); loadThreads();
    const h = location.hash.slice(1);
    if (/^[0-9a-f-]{36}$/.test(h)) openThread(h);
  };
  if (auth()) { auth().onChange(() => { refreshStatus(); loadThreads(); }); start(); } else paintStatus();
  input.focus();
})();
