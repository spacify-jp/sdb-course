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
  // 相談の種類（2026-12-14 佐藤さんの依頼）。いまは選べるだけで、答え方はどのタブも同じ（総合）。
  // タブごとの課題と答え方は検討中。mode は ai-chat に送るが、まだ使っていない
  const MODES = [
    {id: "general", tab: "総合", h: "衛星データのこと、サットAIに何でも聞いてください", lead: "講座・用語集・活用事例など、Satellite to Decision の内容をもとに、出典つきで答えます。", ph: "衛星データや検定のことを質問する", ex: [
      ["SARと光学衛星の違いは？", "雲や夜でも撮れるのはどちらか、使い分けも教えて"],
      ["回帰日数と再訪間隔の違い", "試験でまちがえやすい点もあわせて"],
      ["検定の勉強の進め方", "サテライトデータビジネス検定に向けて、何から、どの順に学べばいい？"],
      ["宇宙業界への転職", "今の経験は、宇宙業界のどんな仕事につながる？"]]},
    {id: "career", tab: "キャリア相談", h: "宇宙業界での仕事を、いっしょに考えます", lead: "今の経験が宇宙業界のどんな仕事につながるか、何から学ぶとよいかを、講座の内容をもとに整理します。", ph: "今の仕事や経験と、気になっていることを書く", ex: [
      ["今の経験は活かせる？", "営業を5年しています。宇宙業界のどんな仕事につながりますか"],
      ["何から学ぶ？", "宇宙業界に移りたいとき、最初の3か月で何を学べばいい？"]]},
    {id: "study", tab: "学習コーチ", h: "検定の勉強を、いっしょに進めます", lead: "分からないところの説明や、試験までの学ぶ順番を、講座の内容をもとに考えます。", ph: "分からないところや、勉強の悩みを書く", ex: [
      ["この違いが分からない", "回帰日数と再訪間隔の違いを、例を使って教えて"],
      ["試験まであと1か月", "毎日30分で、どの章から進めればいい？"]]},
    {id: "select", tab: "衛星・データ選び", h: "目的に合う衛星とデータを選びます", lead: "やりたいこと・場所・頻度・予算から、光学かSARか、どのくらいの細かさが要るか、できないことを整理します。", ph: "やりたいこと・場所・頻度・予算を書く", ex: [
      ["農地を見たい", "農地の様子を月1回見たい。どんな衛星データが合う？費用の目安は？"],
      ["雲が多い地域", "雨の多い地域で、毎週の変化を見たい。何を選べばいい？"]]},
    {id: "cases", tab: "活用事例さがし", h: "あなたの業界の活用事例を探します", lead: "業界や業務を入れると、サイトの記事とレポートから事例を探し、比べて紹介します。", ph: "業界や業務を書く（物流、保険、自治体の防災など）", ex: [
      ["物流での使い方", "物流の会社では、衛星データをどう使っている？"],
      ["保険での使い方", "損害保険で、災害のあとに衛星データを使う例を教えて"]]},
    {id: "vendor", tab: "ベンダー選定", h: "解析を頼む会社の選び方を整理します", lead: "比べる観点、見積りで聞くこと、発注仕様書に書くことを整理します。特定の会社は勧めません。", ph: "頼みたいことと、気になっている点を書く", ex: [
      ["何を比べればいい？", "浸水の範囲の解析を外に頼みたい。会社を比べる観点は？"],
      ["見積りで聞くこと", "見積りを取るときに、事業者に確かめることを挙げて"]]},
    {id: "poc", tab: "PoC設計", h: "試しの導入（PoC）の進め方を考えます", lead: "目的・成功の基準・期間・データ・費用の考え方を、小さく始める形で整理します。", ph: "試したいことと、社内の事情を書く", ex: [
      ["PoCの組み立て", "インフラの点検に衛星データを試したい。PoCで何を決めればいい？"],
      ["成功の基準", "PoCの成功・失敗を、どう決めておけばいい？"]]},
    {id: "proposal", tab: "提案書・稟議", h: "社内に通す提案書・稟議を下書きします", lead: "目的・費用感・できないこと・次の一歩を、上司に伝わる形にまとめます。", ph: "提案したいことと、読む人（上司・役員など）を書く", ex: [
      ["上司への説明", "衛星データを試す予算をとりたい。上司向けの説明の骨組みを作って"],
      ["比較表を作る", "今の現地調査と衛星データを比べる表を作って"]]},
    {id: "code", tab: "コード相談", h: "解析のコードのつまずきを相談できます", lead: "解析エンジニア講座（超入門）のノートブックをもとに、エラーの読み方や直し方を考えます。", ph: "エラーの文や、やりたいことを書く", ex: [
      ["エラーが出た", "Colab で画像を読み込むところでエラーが出ました。どう読めばいい？"],
      ["NDVIの計算", "NDVI を計算するとき、反射率に直すのはなぜ？"]]},
    {id: "training", tab: "研修計画", h: "メンバーの研修計画を作ります", lead: "人数・期間・目標を入れると、どの章をどの順で学ぶかの計画を作ります。", ph: "メンバーの人数・期間・目標を書く", ex: [
      ["新しいメンバーの研修", "新しく来た3人に、3か月で衛星データの基礎を身につけてほしい"],
      ["部内の勉強会", "週1回1時間の勉強会を2か月。どう組み立てる？"]]},
  ];
  const MODE_KEY = "sdb-ai-mode-v1";
  // ?mode=<id> で相談の種類を選んで開く（トップの入口のタブ。2026-12-17）
  let mode = (() => { try {
    const u = new URLSearchParams(location.search).get("mode");
    if (u && MODES.some(x => x.id === u)) { try { S2D.store.set(MODE_KEY, u); } catch(e) {} return u; }
    const m = window.S2D && S2D.store && S2D.store.get(MODE_KEY); return MODES.some(x => x.id === m) ? m : "general"; } catch(e) { return "general"; } })();
  const curMode = () => MODES.find(x => x.id === mode) || MODES[0];
  let thread = null, busy = false, status = null, ctl = null;

  // ---- 記事・講座のページから来たとき（2026-12-14 佐藤さんの依頼）。ai/?about=<ページの場所>&t=<題名>&k=<種類>
  // 入力欄の上に札「記事『…』について質問する ×」を出し、札があるあいだは ai-chat に about を送る（AI はそのページを先に使って答える）。
  // × で外すと、ふだんの「何でも聞ける」に戻る。ページの場所の決まりは assets/ask-ai.js・ai-chat の ABOUT_RE と同じ
  const ABOUT_OK = /^[A-Za-z0-9][A-Za-z0-9_\-\/]*(\?id=[a-z0-9\-]+)?(#[A-Za-z0-9_\-\/]+)?$/;
  let about = (() => {
    const p = new URLSearchParams(location.search), url = p.get("about") || "", t = (p.get("t") || "").trim();
    if (!url || url.length > 200 || !ABOUT_OK.test(url)) return null;
    return {url, title: t.slice(0, 120) || "このページ", kind: (p.get("k") || "記事").slice(0, 12)};
  })();
  const aboutQS = () => about ? "?" + new URLSearchParams({about: about.url, t: about.title, k: about.kind}).toString() : "";
  const aboutEl = $("#ai-about");
  function paintAbout(){
    if (!about) { aboutEl.hidden = true; aboutEl.innerHTML = ""; return; }
    aboutEl.hidden = false;
    aboutEl.innerHTML = `<svg class="doc" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/></svg>` +
      `<a class="t" href="${ROOT}${esc(about.url)}" title="${esc(about.kind)}「${esc(about.title)}」を開く">${esc(about.kind)}「<b>${esc(about.title)}</b>」について質問する</a>` +
      `<button type="button" class="ai-about-x" aria-label="${esc(about.kind)}の指定を外す" title="${esc(about.kind)}の指定を外して、ほかのことも聞く"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
    aboutEl.querySelector(".ai-about-x").onclick = () => {
      about = null; paintAbout(); input.placeholder = curMode().ph;
      history.replaceState(null, "", location.pathname + location.hash);
      if (document.body.classList.contains("ai-empty")) empty();
      input.focus();
    };
  }
  const NOUN = {"講座": "ステップ", "レポート": "見出し"};   // 「この〇〇について」の言い方
  const noun = () => NOUN[about.kind] || about.kind;
  const SUGG = {
    "講座": ["このステップの要点をまとめて", "例を使って、もう一度やさしく説明して", "試験ではどう問われやすい？"],
    "レポート": ["この部分の要点をまとめて", "自分の会社で使うなら、何から始める？", "出てくる言葉をやさしく説明して"],
    "": ["この記事の要点を3つにまとめて", "出てくる専門用語をやさしく説明して", "自分の業界の仕事では、どう使える？"],
  };

  // ---- 文の整形（見出し・箇条書き・表・太字・出典の番号）。HTML は先にすべてエスケープする
  function inline(s, src){
    return s.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>")
      // 講座の章・レポートへのリンク [題名](learn/marketer/#ch05)。このサイトの中の場所だけ（http などは付けない）
      .replace(/\[([^\]\n]{2,120})\]\((?:https:\/\/satellite-to-decision\.com)?\/?([A-Za-z][A-Za-z0-9\/#?=._-]{0,160})\)/g, (m, t, u) => `<a class="ai-link" href="${ROOT}${u}">${t}</a>`)
      // そのまま書かれたこのサイトの URL もリンクにする
      .replace(/(?<![">\/])https:\/\/satellite-to-decision\.com\/([A-Za-z0-9\/#?=._-]{0,160})/g, (m, u) => `<a class="ai-link" href="${ROOT}${u}">${m}</a>`)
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
    if (about) {
      const sg = SUGG[about.kind] || SUGG[""];
      log.innerHTML = `<div class="ai-hello"><div class="ai-mark" aria-hidden="true">${$(".ai-brand svg").outerHTML}</div>
        <h1>この${esc(noun())}について、何でも聞いてください</h1>
        <p>「${esc(about.title)}」の内容をもとに、出典つきで答えます。ほかのことを聞くときは、入力欄の上の札の × を押してください。</p>
        <div class="ai-sugg">${sg.map(x => `<button type="button" data-q="${esc(x)}">${esc(x)}</button>`).join("")}</div>
        </div>`;
      log.querySelectorAll(".ai-sugg button").forEach(b => b.onclick = () => { if (!busy) ask(b.dataset.q); });
      return;
    }
    log.innerHTML = `<div class="ai-hello"><div class="ai-mark" aria-hidden="true">${$(".ai-brand svg").outerHTML}</div>
      <h1>${esc(curMode().h)}</h1>
      <p>${esc(curMode().lead)}</p>
      </div>`;
  }
  function addUser(text, on){
    document.body.classList.remove("ai-empty");
    if (log.querySelector(".ai-hello")) log.innerHTML = "";
    const d = document.createElement("div"); d.className = "ai-msg me" + (on ? " with-on" : "");
    d.innerHTML = (on ? `<span class="ai-on">${esc(on.kind)}「${esc(on.title)}」について</span>` : "") + `<div class="ai-bubble">${esc(text).replace(/\n/g, "<br>")}</div>`;
    log.appendChild(d); scrollDown(true);
  }
  function addBot(){
    const d = document.createElement("div"); d.className = "ai-msg bot";
    d.innerHTML = `<div class="ai-av" aria-hidden="true"><img src="${ROOT}assets/brand/satai.svg" alt="" width="30" height="30"></div><div class="ai-body"><div class="ai-text"><span class="ai-dots"><i></i><i></i><i></i></span></div><div class="ai-extra"></div></div>`;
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
    const qs = new URLSearchParams(aboutQS().slice(1));
    if (q) qs.set("q", q.slice(0, 300));
    const next = "ai/" + (qs.toString() ? "?" + qs.toString() : "");
    notice(`<b>無料の登録をすると、3回まで無料で質問できます。</b><p>メールアドレスに届くリンクか6桁の番号でログインします（パスワードは要りません）。会話の履歴も残ります。</p><a class="ai-btn gold" href="${ROOT}login/?next=${encodeURIComponent(next)}&from=ai">ログインして質問する</a>`, "login");
  }
  function errorCard(code){
    // 使い切った方への特典（2026-12-19 佐藤さんの決定。stripe-checkout の PROMO_CODES、利用規約 第14条の11）。?code= で開くと、申し込みの特典コードの欄に入る
    if (code === "quota") return notice(`<b>無料の3回を使い切りました。</b><p>会員プラン（月額1,480円・税込。全講座見放題）の方は、続けて質問できます（1日${status && status.member_daily || 60}回まで）。</p><p class="ai-promo"><b>使い切った方への特典</b><br>会員プランに初めて申し込む方は、特典コード「SATAI6」で最初の6か月が半額（月額740円・税込）になります。</p><a class="ai-btn gold" href="${ROOT}my/plan/?code=SATAI6&from=ai-quota">特典で会員プランを見る</a><a class="ai-btn line" href="${ROOT}courses/?from=ai">講座の一覧</a>`, "quota");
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
    if (!u) { el.textContent = "無料の登録で3回まで質問できます"; acct.innerHTML = `<a class="ai-login" href="${ROOT}login/?next=${encodeURIComponent("ai/" + aboutQS())}&from=ai">ログイン・無料の登録</a>`; return; }
    acct.innerHTML = `<span class="ai-who">${esc(u.email || "ログイン中")}</span><span class="ai-plan">${status && status.member ? "会員" : "無料"}</span>`;
    if (!status) { el.textContent = ""; return; }
    if (status.enabled === false) el.textContent = "ただいま回答を止めています";
    else if (status.member) el.textContent = `会員は1日${status.member_daily}回まで（今日 ${status.today} 回）`;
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
    const on = about ? {...about} : null;
    addUser(q, on);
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
        body: JSON.stringify({q, thread_id: thread, mode, about: on ? {url: on.url, title: on.title, kind: on.kind} : null})});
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

  // ---- 相談の種類（上の小さなボタンから選ぶ。2026-12-14 佐藤さんの依頼で、タブの列から切り替えのボタンに）
  const modesEl = $("#ai-modes"), agentBtn = $("#ai-agent-btn");
  function paintModes(){
    $("#ai-agent-name").textContent = curMode().tab;
    modesEl.innerHTML = MODES.map(m => `<button type="button" role="menuitemradio" class="ai-mode" data-mode="${m.id}" aria-checked="${m.id === mode}"><b>${esc(m.tab)}</b><span>${esc(m.h)}</span></button>`).join("");
    input.placeholder = about ? `この${noun()}について質問する` : curMode().ph;
  }
  function menu(open){
    modesEl.hidden = !open; agentBtn.setAttribute("aria-expanded", String(open));
    if (open) { const c = modesEl.querySelector('[aria-checked="true"]'); (c || modesEl.firstElementChild).focus(); }
  }
  agentBtn.addEventListener("click", e => { e.stopPropagation(); menu(modesEl.hidden); });
  modesEl.addEventListener("click", e => {
    const b = e.target.closest("[data-mode]");
    if (!b) return;
    menu(false);
    if (b.dataset.mode !== mode) {
      mode = b.dataset.mode;
      try { window.S2D && S2D.store && S2D.store.set(MODE_KEY, mode); } catch(e) {}
      paintModes();
      if (document.body.classList.contains("ai-empty")) empty();
    }
    input.focus();
  });
  document.addEventListener("click", e => { if (!modesEl.hidden && !e.target.closest(".ai-agent")) menu(false); });
  document.addEventListener("keydown", e => {
    if (modesEl.hidden) return;
    if (e.key === "Escape") { menu(false); agentBtn.focus(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const items = [...modesEl.querySelectorAll(".ai-mode")], i = items.indexOf(document.activeElement);
      items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
    }
  });
  paintModes();

  // ---- はじめ
  empty();
  const pre = new URLSearchParams(location.search).get("q");
  if (pre) { input.value = pre.slice(0, 2000); history.replaceState(null, "", location.pathname + aboutQS() + location.hash); }
  paintAbout();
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
