// 有料顧問チャット（2026-12-08）
// ・会員の画面（my/advisor/、data-page="advisor"）：質問を送り、回答を読む。会員でなければ申し込みの案内
// ・確認の画面（advisor/desk/、data-page="advisor-desk"）：Claude の下書きを開いて、直して、送る。確認する人（advisor_staff）だけ
// 表と関数は supabase/advisor.sql。下書きは非公開のリポジトリの ops/advisor/ が作って入れる
(function(){
  const PAGE = document.body.dataset.page;
  if (PAGE !== "advisor" && PAGE !== "advisor-desk") return;
  const ROOT = document.body.dataset.root || "./";
  const A = window.S2D && window.S2D.auth;
  const PRICE = 9800, QUOTA = 3, DAYS = 3;   // 個人の月額（税込）、月の質問数、回答までの営業日
  const SALES_OPEN = true;
  const $ = s => document.querySelector(s);
  const esc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const yen = n => n.toLocaleString("ja-JP") + "円";
  const when = s => { const d = new Date(s); return `${d.getMonth() + 1}月${d.getDate()}日 ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const WD = "日月火水木金土";
  // 受け取りから3営業日の期限（土日を除く。祝日は数えない）
  function due(s){
    const d = new Date(s); let n = 0;
    while (n < DAYS) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n++; }
    d.setHours(23, 59, 0, 0); return d;
  }
  const dueLabel = d => `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`;
  // 本文の表示：段落、箇条書き、**太字**、[文字](https://…) のリンクだけ
  function fmt(text){
    const out = []; let ul = false;
    for (const raw of String(text || "").split("\n")) {
      let t = esc(raw.trim())
        .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
        .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
      if (/^(- |・)/.test(t)) { if (!ul) { out.push("<ul>"); ul = true; } out.push("<li>" + t.replace(/^(- |・)/, "") + "</li>"); continue; }
      if (ul) { out.push("</ul>"); ul = false; }
      if (/^#{2,3} /.test(t)) out.push("<h4>" + t.replace(/^#+ /, "") + "</h4>");
      else if (t) out.push("<p>" + t + "</p>");
    }
    if (ul) out.push("</ul>");
    return out.join("");
  }
  async function sb(){ return A.client(); }
  async function rpc(fn, args){
    const {data, error} = await (await sb()).rpc(fn, args || {});
    if (error) throw new Error(error.message || "error");
    return data;
  }
  const loginUrl = next => `${ROOT}login/?next=${encodeURIComponent(next)}`;

  // ------------------------------------------------------------ 会員の画面
  function client(){
    const box = $("#adv-body"), qs = new URLSearchParams(location.search);
    const back = location.origin + location.pathname;
    const say = (t, bad) => { const p = $("#adv-msg"); if (p) { p.textContent = t; p.style.color = bad ? "var(--ng)" : ""; } };
    const terms = `<section class="panel"><h2>ご利用の条件</h2><table class="plan-terms"><tbody>
      <tr><th>料金</th><td>月額 ${yen(PRICE)}（税込）。お申し込みの日から1か月ごとに自動で更新します</td></tr>
      <tr><th>質問の数</th><td>1か月（毎月1日から末日まで）に${QUOTA}問まで。同じ件への追加の質問も1問と数えます。残りは翌月に繰り越しません</td></tr>
      <tr><th>回答までの日数</th><td>受け取りから${DAYS}営業日以内（土日祝と年末年始を除く）に、このページにお答えします。メールでもお知らせします</td></tr>
      <tr><th>回答の作り方</th><td>AI（Claude）が講座の本文と公開の資料をもとに下書きを作り、運営者が確かめて直してからお送りします。質問の本文は、下書きを作るために Anthropic の AI に送ります（メールアドレスは送りません）</td></tr>
      <tr><th>お答えできないこと</th><td>特定の会社・製品の推薦や優劣の判断、法律・契約・税務の個別の判断、本試験の問題や正解の予想。衛星データの調達や解析の代行もお受けしていません。お答えは情報の提供で、結果を保証するものではありません</td></tr>
      <tr><th>お支払い</th><td>クレジットカード（Stripe）</td></tr>
      <tr><th>解約</th><td>このページの「契約の確認・解約」から、いつでも。お支払い済みの期間の終わりまで使えます。日割りの返金はありません</td></tr>
      </tbody></table><p class="plan-fine"><a href="${ROOT}legal/">特定商取引法に基づく表示</a>　<a href="${ROOT}terms/#advisor">利用規約（第14条の3）</a>　<a href="${ROOT}privacy/">プライバシーポリシー</a></p></section>`;
    const intro = `<section class="panel adv-intro"><h2>衛星データ利活用 有料顧問チャット</h2>
      <p>「自社の業務に衛星データが使えるか」「光学と SAR のどちらで考えるべきか」「社内の企画書の筋はこれでよいか」など、衛星データの使い方の相談に、根拠を添えてお答えします。</p>
      <ol class="adv-flow"><li><b>質問を送る</b><span>このページから。いつでも</span></li><li><b>AI が下書き</b><span>講座と公開の資料から、根拠つきで</span></li><li><b>運営者が確かめて直す</b><span>${DAYS}営業日以内にお返事</span></li></ol>
      <p class="adv-price"><b>${yen(PRICE)}</b>／月（税込）・月${QUOTA}問まで</p>
      <p style="font-size:13px;color:var(--muted);margin:0">まずは無料で試したい方は、<a href="${ROOT}ask/">AI に質問する</a>（無料・AI だけで回答）もお使いいただけます。法人で月10問までの顧問をご希望の方は、<a href="${ROOT}business/">法人の方へ</a>からお見積りをどうぞ。</p></section>`;

    async function call(fn, body){
      const {data, error} = await (await sb()).functions.invoke(fn, {body});
      if (error) { let m = ""; try { m = (await error.context.json()).error; } catch(e) {} throw new Error(m || error.message); }
      return data;
    }

    async function render(){
      if (!A || !A.user) {
        box.innerHTML = intro + `<section class="panel"><p style="margin:0 0 12px">お申し込みとご質問には、先にログインしてください（メールアドレスだけでログインできます）。</p><a class="btn gold" href="${loginUrl("my/advisor/")}">ログインする</a></section>` + terms;
        return;
      }
      box.innerHTML = `<section class="panel"><p>読み込んでいます…</p></section>`;
      let st;
      try { st = await rpc("advisor_status"); } catch(e) { box.innerHTML = intro + `<section class="panel"><p>準備中です。少し時間をおいて、もう一度開いてください。</p></section>`; return; }
      if (!st.member) {
        const btn = SALES_OPEN ? `<button type="button" class="btn gold" id="adv-buy">月額 ${yen(PRICE)} で申し込む</button>
          <p class="plan-consent">お申し込みのボタンを押すと、<a href="${ROOT}terms/" target="_blank" rel="noopener">利用規約</a>と<a href="${ROOT}privacy/" target="_blank" rel="noopener">プライバシーポリシー</a>に同意したことになります。お支払いの前に、Stripe の画面で金額と更新の条件をもう一度確かめられます。</p>`
          : `<p class="soon-note">お申し込みは、まもなく始まります。</p>`;
        box.innerHTML = intro + `<section class="panel"><p style="margin:0 0 12px">ログイン中：<b>${esc(A.user.email)}</b></p>${btn}<p id="adv-msg" role="status" style="font-size:13px;margin:10px 0 0"></p></section>` + terms;
        const b = $("#adv-buy");
        if (b) b.onclick = async () => {
          b.disabled = true; say("Stripe のお支払いの画面を開いています…");
          try { const d = await call("stripe-checkout", {course: "advisor", plan: "monthly", back}); location.href = d.url; }
          catch(e) { say(e.message === "already" ? "すでにお申し込み済みです。ページを読み直してください。" : "開けませんでした。時間をおいて、もう一度お試しください。", true); b.disabled = false; }
        };
        return;
      }
      const {data: rows} = await (await sb()).from("advisor_messages").select("id,created_at,author,body,reply_to,status").order("id").limit(500);
      const list = rows || [];
      const answers = {}; list.filter(m => m.author === "advisor").forEach(m => { (answers[m.reply_to] = answers[m.reply_to] || []).push(m); });
      const thread = list.filter(m => m.author === "client").map(q => {
        const ans = (answers[q.id] || []).map(a => `<div class="adv-msg them"><div class="adv-who">顧問からの回答<span>${when(a.created_at)}</span></div><div class="adv-text">${fmt(a.body)}</div></div>`).join("");
        const wait = ans ? "" : `<p class="adv-wait">回答を準備しています。${dueLabel(due(q.created_at))}までにお答えします。</p>`;
        return `<div class="adv-msg me"><div class="adv-who">あなたの質問<span>${when(q.created_at)}</span></div><div class="adv-text">${fmt(q.body)}</div></div>${ans}${wait}`;
      }).join("");
      const left = Math.max(0, st.quota - st.used);
      box.innerHTML = `<section class="panel"><div class="panel-h"><span>有料顧問チャット</span><span style="font-size:13px;font-weight:400;color:var(--muted)">今月の残り <b>${left}</b> / ${st.quota}問</span></div>
        <div class="adv-thread" id="adv-thread">${thread || '<p style="color:var(--muted);margin:0">まだ質問はありません。下の欄から送ってください。</p>'}</div></section>
        <section class="panel"><h2>質問を送る</h2>
        ${left ? `<textarea id="adv-q" class="adv-input" maxlength="4000" placeholder="例：自治体で、農地の作付けの確認に衛星データを使いたいと考えています。光学と SAR のどちらで考えるべきでしょうか。前提として…"></textarea>
        <p style="font-size:12.5px;color:var(--muted);margin:6px 0 10px">背景（業種、目的、予算や期限の感じ）を書いていただくと、具体的にお答えできます。個人のお名前や、社外秘の情報は書かないでください。</p>
        <button type="button" class="btn gold" id="adv-send">送る</button>` : `<p style="margin:0">今月の質問の数（${st.quota}問）を使い切りました。来月1日から、また送れます。</p>`}
        <p id="adv-msg" role="status" style="font-size:13px;margin:10px 0 0"></p></section>
        <section class="panel"><h2>契約</h2><button type="button" class="btn line" id="adv-portal">契約の確認・解約</button></section>` + terms;
      const th = $("#adv-thread"); th.scrollTop = th.scrollHeight;
      const s = $("#adv-send");
      if (s) s.onclick = async () => {
        const v = $("#adv-q").value.trim();
        if (v.length < 5) { say("質問を入れてください（5文字以上）。", true); return; }
        s.disabled = true; say("送っています…");
        try { await rpc("advisor_ask", {p_body: v}); await render(); say(`受け付けました。${dueLabel(due(new Date()))}までにお答えします。`); }
        catch(e) { s.disabled = false; say(/quota/.test(e.message) ? "今月の質問の数を使い切っています。" : /not_member/.test(e.message) ? "会員の状態を確かめられませんでした。ページを読み直してください。" : "送れませんでした。時間をおいて、もう一度お試しください。", true); }
      };
      $("#adv-portal").onclick = async () => {
        $("#adv-portal").disabled = true;
        try { const d = await call("stripe-portal", {back}); location.href = d.url; } catch(e) { $("#adv-portal").disabled = false; say("開けませんでした。時間をおいて、もう一度お試しください。", true); }
      };
    }
    let who;
    const go = () => (A ? A.ready : Promise.resolve()).then(() => { who = A && A.user ? A.user.id : null; return render(); });
    if (qs.get("done") === "1") {   // お支払いのあと：Stripe からの知らせが届くまで少し待つ
      let n = 0; const tick = async () => { await render(); if (!$("#adv-portal") && ++n < 8) setTimeout(tick, 2500); };
      (A ? A.ready : Promise.resolve()).then(() => { who = A && A.user ? A.user.id : null; return tick(); });
    } else go();
    if (A) A.onChange(u => { const id = u ? u.id : null; if (who !== undefined && id !== who) { who = id; render(); } });
  }

  // ------------------------------------------------------------ 確認の画面（佐藤さん）
  function desk(){
    const box = $("#desk"), qs = new URLSearchParams(location.search);
    let items = [], cur = null, tab = "ready", saveTimer = null, armed = false;
    const say = (t, bad) => { const p = $("#d-msg"); if (p) { p.textContent = t; p.style.color = bad ? "var(--ng)" : ""; } };
    const group = it => it.status === "answered" ? "sent" : it.draft ? "ready" : "wait";
    const TABS = [["ready", "下書きあり"], ["wait", "下書き待ち"], ["sent", "送った"]];

    async function load(){
      items = await rpc("advisor_queue") || [];
    }
    function list(){
      const n = k => items.filter(it => group(it) === k).length;
      const rows = items.filter(it => group(it) === tab).sort((a, b) => tab === "sent" ? b.id - a.id : a.id - b.id);
      return `<div class="desk-tabs" role="tablist">${TABS.map(([k, t]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === tab}">${t}<span>${n(k)}</span></button>`).join("")}</div>
        <div class="desk-list">${rows.map(it => {
          const d = due(it.created_at), late = it.status !== "answered" && d < new Date();
          return `<button type="button" class="desk-item${cur && cur.id === it.id ? " on" : ""}" data-id="${it.id}">
            <span class="di-top"><b>#${it.id}</b>${it.status === "answered" ? `<span>送信 ${when(it.answered_at)}</span>` : `<span class="${late ? "late" : ""}">期限 ${dueLabel(d)}</span>`}</span>
            <span class="di-body">${esc(it.body.slice(0, 70))}</span><span class="di-who">${esc(it.email || "")}${it.plan === "corporate" ? "（法人）" : ""}</span></button>`;
        }).join("") || '<p class="desk-empty">ありません</p>'}</div>`;
    }
    async function detail(){
      if (!cur) return `<div class="desk-none"><p>左の一覧から質問を選んでください。</p></div>`;
      const {data: hist} = await (await sb()).from("advisor_messages").select("id,created_at,author,body,reply_to").eq("user_id", cur.user_id).lt("id", cur.id).order("id", {ascending: false}).limit(6);
      const past = (hist || []).reverse().map(m => `<div class="adv-msg ${m.author === "client" ? "me" : "them"} small"><div class="adv-who">${m.author === "client" ? "質問" : "回答"}<span>${when(m.created_at)}</span></div><div class="adv-text">${fmt(m.body)}</div></div>`).join("");
      const text = cur.status === "answered" ? (cur.edited || "") : (cur.edited != null && cur.edited !== "" ? cur.edited : (cur.draft || ""));
      const sent = cur.status === "answered";
      return `<div class="desk-head"><b>#${cur.id}</b>　${esc(cur.email || "")}${cur.plan === "corporate" ? "（法人）" : ""}　受け取り ${when(cur.created_at)}　${sent ? "送信済み" : "期限 " + dueLabel(due(cur.created_at))}${cur.member === false ? '　<b style="color:var(--ng)">契約が切れています</b>' : ""}</div>
        ${past ? `<details class="desk-past"><summary>これまでのやりとり（${(hist || []).length}件）</summary>${past}</details>` : ""}
        <div class="adv-msg me"><div class="adv-who">質問</div><div class="adv-text">${fmt(cur.body)}</div></div>
        ${cur.notes ? `<div class="desk-notes"><div class="adv-who">Claude のメモ（顧客には見えません）</div>${fmt(cur.notes)}</div>` : ""}
        ${!cur.draft && !sent ? `<p class="soon-note">Claude の下書きはまだです（1日3回、9時・13時・18時ごろに作ります）。待たずに書いて送ってもかまいません。</p>` : ""}
        <label class="desk-label" for="d-text">${sent ? "送った回答" : "回答（直してから送る）"}</label>
        <textarea id="d-text" class="desk-text"${sent ? " readonly" : ""}>${esc(text)}</textarea>
        ${sent ? "" : `<div class="desk-actions"><button type="button" class="btn gold" id="d-send">顧客に送る</button>
          <button type="button" class="btn line" id="d-save">途中を保存</button>
          ${cur.draft ? `<button type="button" class="btn ghost" id="d-reset">Claude の下書きに戻す</button>` : ""}
          <span class="desk-hint">⌘/Ctrl + Enter でも送れます（2回押す）</span></div>`}
        <p id="d-msg" role="status" style="font-size:13px;margin:8px 0 0"></p>
        <details class="desk-preview"><summary>顧客の画面での見え方</summary><div class="adv-msg them"><div class="adv-text" id="d-prev">${fmt(text)}</div></div></details>`;
    }
    async function paint(){
      box.innerHTML = `<div class="desk-grid"><aside class="desk-side">${list()}</aside><section class="desk-main" id="d-main">${await detail()}</section></div>`;
      box.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { tab = b.dataset.tab; paint(); });
      box.querySelectorAll("[data-id]").forEach(b => b.onclick = () => select(Number(b.dataset.id)));
      const t = $("#d-text"); if (!t || t.readOnly) return;
      t.focus(); t.setSelectionRange(0, 0);
      t.oninput = () => { $("#d-prev").innerHTML = fmt(t.value); disarm(); clearTimeout(saveTimer); saveTimer = setTimeout(save, 1500); say(""); };
      t.onkeydown = e => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); send(); } };
      $("#d-send").onclick = send;
      $("#d-save").onclick = () => save(true);
      if ($("#d-reset")) $("#d-reset").onclick = () => { t.value = cur.draft || ""; t.oninput(); };
    }
    function disarm(){ armed = false; const b = $("#d-send"); if (b) b.textContent = "顧客に送る"; }
    async function save(loud){
      const t = $("#d-text"); if (!t || !cur) return;
      try { await rpc("advisor_save", {p_id: cur.id, p_text: t.value}); cur.edited = t.value; say(loud ? "保存しました。" : "自動で保存しました。"); }
      catch(e) { say("保存できませんでした。", true); }
    }
    async function send(){
      const t = $("#d-text"), b = $("#d-send"); if (!t || !cur) return;
      if (t.value.trim().length < 1) { say("回答が空です。", true); return; }
      if (!armed) { armed = true; b.textContent = "もう一度押すと送ります"; say("送る前に、宛先と本文をもう一度確かめてください。"); return; }
      b.disabled = true; clearTimeout(saveTimer); say("送っています…");
      try {
        await rpc("advisor_send", {p_id: cur.id, p_body: t.value});
        const done = cur.id; await load();
        const next = items.filter(it => group(it) === "ready" && it.id !== done).sort((a, b) => a.id - b.id)[0];
        cur = next || items.find(it => it.id === done) || null; tab = next ? "ready" : "sent"; armed = false;
        await paint(); say(`#${done} を送りました。顧客の画面に出て、1時間以内にメールでも知らせます。${next ? "次の質問を開きました。" : ""}`);
      } catch(e) { b.disabled = false; armed = false; b.textContent = "顧客に送る"; say("送れませんでした：" + e.message, true); }
    }
    async function select(id){
      if ($("#d-text") && !$("#d-text").readOnly && cur && $("#d-text").value !== (cur.edited ?? cur.draft ?? "")) await save();
      cur = items.find(it => it.id === id) || null; armed = false;
      if (cur) { tab = group(cur); history.replaceState(null, "", "?id=" + id); }
      await paint();
    }
    async function render(){
      if (!A || !A.user) { box.innerHTML = `<section class="panel"><p style="margin:0 0 12px">確認の画面です。ログインしてください。</p><a class="btn gold" href="${loginUrl("advisor/desk/")}">ログインする</a></section>`; return; }
      box.innerHTML = `<section class="panel"><p>読み込んでいます…</p></section>`;
      let st = {};
      try { st = await rpc("advisor_status"); } catch(e) {}
      if (!st.staff) { box.innerHTML = `<section class="panel"><p style="margin:0">この画面は、確認する人だけが使えます（ログイン中：${esc(A.user.email)}）。</p></section>`; return; }
      await load();
      const want = Number(qs.get("id"));
      cur = items.find(it => it.id === want) || items.filter(it => group(it) === "ready").sort((a, b) => a.id - b.id)[0] || null;
      if (cur) tab = group(cur);
      await paint();
    }
    let who;
    (A ? A.ready : Promise.resolve()).then(() => { who = A && A.user ? A.user.id : null; return render(); });
    if (A) A.onChange(u => { const id = u ? u.id : null; if (who !== undefined && id !== who) { who = id; render(); } });
    window.addEventListener("beforeunload", () => { if (saveTimer) save(); });
  }

  if (PAGE === "advisor") client(); else desk();
})();
