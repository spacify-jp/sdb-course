// サットSPACE の画面（space/app/、data-page="space"。2026-12-17 佐藤さんの依頼）
// 登録（プロフィールと区分・ラベル）→ さがす → つながりの申請 → 承認されたらメッセージ。
// 表は直接読まず、supabase/space.sql の関数（space_me・space_save・space_search・space_profile・space_request・space_answer・
// space_withdraw・space_links_list・space_thread・space_send・space_block・space_blocks_list・space_report・space_viewers・space_leave）だけを呼ぶ。
// ラベルの選択肢は window.SPACE（data/space.json。scripts/space.py がページに入れる）
(function(){
  if (document.body.dataset.page !== "space") return;
  const ROOT = document.body.dataset.root || "./";
  const A = window.S2D && window.S2D.auth;
  const CFG = window.SPACE || {groups: [], axes: [], sorts: []};
  const box = document.querySelector("#sp-app");
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const GROUP = Object.fromEntries(CFG.groups.map(g => [g.id, g]));
  const LABEL = {}; CFG.axes.forEach(a => a.labels.forEach(l => { LABEL[l.id] = {name: l.name, axis: a.id, hidden: l.hidden}; }));
  const when = s => { if (!s) return ""; const d = new Date(s), n = new Date(); const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
    return d.toDateString() === n.toDateString() ? hm : `${d.getMonth() + 1}/${d.getDate()}${d.getFullYear() !== n.getFullYear() ? " " + d.getFullYear() : ""} ${hm}`; };
  const ago = s => { const m = (Date.now() - new Date(s)) / 60000; if (m < 60) return "1時間以内"; if (m < 1440) return Math.floor(m / 60) + "時間前"; if (m < 1440 * 30) return Math.floor(m / 1440) + "日前"; return "30日より前"; };
  const ERR = {login: "ログインしてください。", tier: "会員プランの方が使えます。", profile: "先にプロフィールを登録してください。", gone: "この方は見られません（登録をやめたか、ブロックの関係にあります）。",
    exists: "すでに申請しているか、つながっています。", declined: "この方には、しばらく申請できません。", self: "自分には申請できません。",
    cap: "今月の申請の上限に達しました。来月の1日から、また送れます。", labels: "組み合わせられる条件の数を超えています。", name: "表示の名前を入れてください。",
    grp: "区分を選んでください。", url: "URL は https:// から入れてください。", empty: "メッセージを入れてください。", reason: "理由を選んでください。"};
  let me = null, poll = null;
  const state = {grp: "", labels: [], sort: "login", offset: 0, items: [], total: 0};

  async function rpc(fn, args){
    const sb = await A.client();
    const {data, error} = await sb.rpc(fn, args || {});
    if (error) throw error;
    return data;
  }
  const fail = (el, d) => { if (el) { el.textContent = (d && ERR[d.error]) || "うまくいきませんでした。時間をおいて、もう一度お試しください。"; el.classList.add("bad"); } };
  const toast = t => { let e = $("#sp-toast"); if (!e) { e = document.createElement("div"); e.id = "sp-toast"; e.className = "sp-toast"; e.setAttribute("role", "status"); document.body.appendChild(e); }
    e.textContent = t; e.classList.add("on"); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove("on"), 2600); };

  // ---------------------------------------------------------------- 部品
  function avatar(p){
    const ch = String(p.org || p.name || "?").trim().slice(0, 1);
    return `<span class="sp-av g-${esc(p.grp)}" aria-hidden="true">${esc(ch)}</span>`;
  }
  function chips(ids, cls){
    return (ids || []).filter(id => LABEL[id] && !LABEL[id].hidden).map(id => `<span class="sp-lb a-${LABEL[id].axis}${cls ? " " + cls : ""}">${esc(LABEL[id].name)}</span>`).join("");
  }
  function linkState(l){
    if (!l) return "";
    if (l.status === "accepted") return `<span class="sp-st ok">つながっています</span>`;
    if (l.status === "pending") return `<span class="sp-st">${l.mine ? "申請中" : "申請が届いています"}</span>`;
    return "";
  }
  function card(p, extra){
    const g = GROUP[p.grp];
    return `<a class="sp-card" href="#p/${esc(p.id)}">
      <div class="sp-card-top">${avatar(p)}<div class="sp-who"><b>${esc(p.name)}</b>${p.verified ? `<span class="sp-ver" title="運営が所属を確かめました">確認済み</span>` : ""}
        <small>${esc([p.org, p.title].filter(Boolean).join("　"))}</small></div></div>
      ${g ? `<span class="sp-grp g-${esc(p.grp)}">${esc(g.name)}</span>` : ""}
      ${p.headline ? `<p class="sp-hl">${esc(p.headline)}</p>` : ""}
      <div class="sp-lbs">${chips((p.labels || []).filter(id => LABEL[id] && LABEL[id].axis === "seek"), "seek")}${chips((p.labels || []).filter(id => LABEL[id] && LABEL[id].axis !== "seek"))}</div>
      <div class="sp-card-foot">${linkState(p.link)}${extra || ""}</div></a>`;
  }
  function tabs(cur){
    const badge = n => n ? `<span class="sp-badge">${n}</span>` : "";
    const t = [["find", "さがす", 0], ["links", "つながり", (me.incoming || 0) + (me.unread || 0)], ["viewers", "見た人", 0], ["me", "プロフィール", 0]];
    return `<nav class="sp-tabs" aria-label="サットSPACE の中の案内">${t.map(([h, n, b]) => `<a href="#${h}"${h === cur ? ' aria-current="page"' : ""}>${n}${badge(b)}</a>`).join("")}</nav>`;
  }
  function shell(cur, html){
    stopPoll();
    box.innerHTML = tabs(cur) + `<div class="sp-view">${html}</div>`;
    window.scrollTo(0, 0);
  }

  // ---------------------------------------------------------------- 入口の画面
  function gate(html){ stopPoll(); box.innerHTML = `<section class="panel sp-gate">${html}</section>`; }
  function needLogin(){
    gate(`<h2>ログインして始める</h2><p>サットSPACE は、ログインして使います。メールアドレスに届くリンクか6桁の番号でログインできます（パスワードは要りません）。</p>
      <a class="btn gold" href="${ROOT}login/?next=${encodeURIComponent("space/app/")}">ログインする</a>
      <p class="sp-fine"><a href="${ROOT}space/">サットSPACE について</a></p>`);
  }
  function needPlan(){
    gate(`<h2>会員プランの方が使えます</h2><p>サットSPACE は、いまは会員プラン（月額1,480円、全講座・レポート・サットAI も見放題）の方が使えます。</p>
      <a class="btn gold" href="${ROOT}my/plan/">会員プランを見る</a>
      <p class="sp-fine"><a href="${ROOT}space/">サットSPACE について</a></p>`);
  }

  // ---------------------------------------------------------------- プロフィール（登録と編集）
  function profileForm(first){
    const p = me.profile || {};
    const has = new Set(p.labels || []);
    const grp = CFG.groups.map(g => `<label class="sp-chip big"><input type="radio" name="grp" value="${g.id}"${p.grp === g.id ? " checked" : ""}><span><b>${esc(g.name)}</b><small>${esc(g.d)}</small></span></label>`).join("");
    const axes = CFG.axes.map(a => `<fieldset class="sp-fs"><legend>${esc(a.name)}<small>いくつでも</small></legend><div class="sp-chips">${
      a.labels.filter(l => !l.hidden || has.has(l.id)).map(l => `<label class="sp-chip"><input type="checkbox" name="lb" value="${l.id}"${has.has(l.id) ? " checked" : ""}><span>${esc(l.name)}</span></label>`).join("")}</div></fieldset>`).join("");
    const html = `<form class="sp-form" id="sp-pf" novalidate>
      ${first ? `<div class="sp-hello"><h2>プロフィールを登録する</h2><p>登録すると、ほかの方をさがせるようになります。会社名・肩書き・「求めていること」を書いておくと、合う相手から申請が届きやすくなります。年齢や性別は聞きません。写真もありません。</p></div>` : `<h2>プロフィール</h2>`}
      <fieldset class="sp-fs"><legend>区分<span class="req">必須</span></legend><div class="sp-grpchips">${grp}</div></fieldset>
      <div class="sp-row2">
        <label class="sp-f"><span>表示の名前<span class="req">必須</span></span><input name="name" maxlength="60" value="${esc(p.name)}" placeholder="山田 太郎、または会社名"></label>
        <label class="sp-f"><span>会社・団体・学校</span><input name="org" maxlength="100" value="${esc(p.org)}" placeholder="○○株式会社"></label>
      </div>
      <div class="sp-row2">
        <label class="sp-f"><span>肩書き</span><input name="title" maxlength="60" value="${esc(p.title)}" placeholder="事業開発、GISエンジニア など"></label>
        <label class="sp-f"><span>Webサイト・SNS の URL</span><input name="url" type="url" maxlength="300" value="${esc(p.url)}" placeholder="https://"></label>
      </div>
      <label class="sp-f"><span>ひとこと（カードに出ます。140字まで）</span><input name="headline" maxlength="140" value="${esc(p.headline)}" placeholder="農地の衛星データ解析を受注したい。まずは情報交換から"></label>
      ${axes}
      <label class="sp-f"><span>自己紹介・事業の紹介（1,500字まで）</span><textarea name="about" rows="6" maxlength="1500" placeholder="していること、これまでの経験、相手に求めること、提供できることなど">${esc(p.about)}</textarea></label>
      <label class="sp-check"><input type="checkbox" name="visible"${p.visible === false ? "" : " checked"}><span>検索に出す（外すと、新しい相手のさがす画面に出なくなります。つながっている相手とのやりとりは続きます）</span></label>
      <p class="sp-fine">プロフィールは、サットSPACE に登録したログイン中の方にだけ見えます。メールアドレスは相手に見せません。</p>
      <div class="sp-actions"><button class="btn gold" type="submit">${first ? "登録して、さがす" : "保存する"}</button><span class="sp-msg" id="sp-pf-msg" role="status"></span></div>
    </form>
    ${first ? "" : `<section class="panel sp-sub"><h3>ブロックしている方</h3><div id="sp-blocks"><p class="sp-fine">読み込んでいます…</p></div></section>
    <section class="panel sp-sub"><h3>登録をやめる</h3><p class="sp-fine">プロフィール、つながり、メッセージを消します。元に戻せません。</p><button class="btn line small" type="button" id="sp-leave">登録をやめる</button><span class="sp-msg" id="sp-leave-msg"></span></section>`}`;
    shell("me", html);
    if (first) { const t = $(".sp-tabs"); if (t) t.remove(); }
    $("#sp-pf").onsubmit = async e => {
      e.preventDefault();
      const f = e.target, msg = $("#sp-pf-msg"); msg.classList.remove("bad");
      const g = f.querySelector("input[name=grp]:checked");
      const body = {grp: g ? g.value : "", name: f.name.value, org: f.org.value, title: f.title.value, url: f.url.value, headline: f.headline.value, about: f.about.value,
        visible: f.visible.checked, labels: $$("input[name=lb]:checked", f).map(i => i.value)};
      if (!body.grp) return fail(msg, {error: "grp"});
      if (!body.name.trim()) return fail(msg, {error: "name"});
      if (body.url.trim() && !/^https?:\/\/\S+$/.test(body.url.trim())) return fail(msg, {error: "url"});
      msg.textContent = "保存しています…";
      try { const d = await rpc("space_save", {p: body}); if (!d || d.error) return fail(msg, d); await loadMe(); toast("保存しました"); if (first) location.hash = "#find"; else msg.textContent = "保存しました"; }
      catch(err) { fail(msg); }
    };
    if (!first) {
      rpc("space_blocks_list").then(list => {
        const el = $("#sp-blocks"); if (!el) return;
        el.innerHTML = list && list.length ? list.map(b => `<p class="sp-blk">${esc(b.name)}${b.org ? `（${esc(b.org)}）` : ""} <button class="btn line small" type="button" data-unblock="${esc(b.id)}">ブロックを外す</button></p>`).join("") : `<p class="sp-fine">いません。</p>`;
        $$("[data-unblock]", el).forEach(b => b.onclick = async () => { b.disabled = true; try { await rpc("space_block", {p_id: b.dataset.unblock, p_on: false}); b.parentNode.remove(); toast("ブロックを外しました"); } catch(e) { b.disabled = false; } });
      }).catch(() => {});
      let armed = false;
      $("#sp-leave").onclick = async ev => {
        const b = ev.target;
        if (!armed) { armed = true; b.textContent = "もう一度押すと、消します"; return; }
        b.disabled = true;
        try { await rpc("space_leave"); await loadMe(); toast("登録をやめました"); route(); } catch(e) { b.disabled = false; fail($("#sp-leave-msg")); }
      };
    }
  }

  // ---------------------------------------------------------------- さがす
  function findView(){
    const lim = (me.limits && me.limits.search_labels) || 1;
    const grp = `<label class="sp-chip"><input type="radio" name="fg" value=""${state.grp ? "" : " checked"}><span>すべて</span></label>` +
      CFG.groups.map(g => `<label class="sp-chip g"><input type="radio" name="fg" value="${g.id}"${state.grp === g.id ? " checked" : ""}><span>${esc(g.name)}</span></label>`).join("");
    const axes = CFG.axes.map(a => `<div class="sp-axis"><p>${esc(a.name)}</p><div class="sp-chips">${a.labels.filter(l => !l.hidden).map(l =>
      `<label class="sp-chip"><input type="checkbox" name="fl" value="${l.id}"${state.labels.includes(l.id) ? " checked" : ""}><span>${esc(l.name)}</span></label>`).join("")}</div></div>`).join("");
    shell("find", `<div class="sp-search">
      <div class="sp-sbar"><div class="sp-chips">${grp}</div>
        <button type="button" class="btn line small" id="sp-more-f" aria-expanded="${state.labels.length ? "true" : "false"}">ラベルで絞り込む${state.labels.length ? `（${state.labels.length}）` : ""}</button></div>
      <div class="sp-filter" id="sp-filter"${state.labels.length ? "" : " hidden"}>${axes}
        <p class="sp-fine">選んだラベルをすべて持つ方が出ます。${lim < 12 ? `いまのプランでは、区分とラベルを合わせて${lim}つまで組み合わせられます。` : ""}</p>
        <button type="button" class="btn line small" id="sp-clear">条件を外す</button></div>
      <div class="sp-rbar"><span id="sp-count" aria-live="polite"></span>
        <label class="sp-sort">並び順 <select id="sp-sort">${CFG.sorts.map(([v, n]) => `<option value="${v}"${state.sort === v ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label></div>
      <p class="sp-msg" id="sp-find-msg" role="status"></p>
      <div class="sp-grid" id="sp-grid"></div>
      <p class="sp-center"><button class="btn line" type="button" id="sp-next" hidden>もっと見る</button></p></div>`);
    const run = () => { state.offset = 0; state.items = []; search(); };
    $$("input[name=fg]").forEach(i => i.onchange = () => { state.grp = i.value; run(); });
    $$("input[name=fl]").forEach(i => i.onchange = () => { state.labels = $$("input[name=fl]:checked").map(x => x.value); $("#sp-more-f").textContent = "ラベルで絞り込む" + (state.labels.length ? `（${state.labels.length}）` : ""); run(); });
    $("#sp-more-f").onclick = e => { const f = $("#sp-filter"); f.hidden = !f.hidden; e.target.setAttribute("aria-expanded", String(!f.hidden)); };
    $("#sp-clear").onclick = () => { state.labels = []; state.grp = ""; findView(); };
    $("#sp-sort").onchange = e => { state.sort = e.target.value; run(); };
    $("#sp-next").onclick = () => { state.offset = state.items.length; search(); };
    search();
  }
  async function search(){
    const msg = $("#sp-find-msg"), grid = $("#sp-grid"); if (!grid) return;
    msg.textContent = ""; msg.classList.remove("bad");
    if (!state.offset) grid.innerHTML = `<p class="sp-fine">さがしています…</p>`;
    let d;
    try { d = await rpc("space_search", {p_grp: state.grp || null, p_labels: state.labels, p_sort: state.sort, p_offset: state.offset}); }
    catch(e) { grid.innerHTML = ""; return fail(msg); }
    if (!d || d.error) { grid.innerHTML = ""; return fail(msg, d && d.error === "labels" ? {error: "labels"} : d); }
    state.items = state.items.concat(d.items); state.total = d.total;
    $("#sp-count").textContent = `${d.total}件`;
    grid.innerHTML = state.items.length ? state.items.map(p => card(p)).join("") :
      `<div class="sp-empty"><p>この条件に合う方は、まだいません。</p><p class="sp-fine">条件を減らすか、並び順を変えてみてください。サットSPACE は始めたばかりです。自分のプロフィールの「求めていること」を書いておくと、合う方から申請が届きます。</p></div>`;
    $("#sp-next").hidden = state.items.length >= d.total;
  }

  // ---------------------------------------------------------------- 1人のページ
  async function profileView(id){
    shell("", `<p class="sp-fine">読み込んでいます…</p>`);
    let p; try { p = await rpc("space_profile", {p_id: id}); } catch(e) { p = null; }
    if (!p || p.error) return shell("", `<section class="panel"><p>${esc((p && ERR[p.error]) || "読み込めませんでした。")}</p><a href="#find">さがすに戻る</a></section>`);
    const l = p.link, g = GROUP[p.grp];
    const left = me.limits ? Math.max(0, me.limits.req_month - me.used_month) : 0;
    let act = "";
    if (p.me) act = `<a class="btn line" href="#me">プロフィールを直す</a>`;
    else if (l && l.status === "accepted") act = `<a class="btn gold" href="#m/${l.id}">メッセージを送る</a>`;
    else if (l && l.status === "pending" && l.mine) act = `<p class="sp-st">申請中です。相手の承認を待っています。</p><button class="btn line small" type="button" id="sp-wd">申請を取り下げる</button>`;
    else if (l && l.status === "pending") act = `<p class="sp-st">この方から申請が届いています。${l.note ? `<br><q>${esc(l.note)}</q>` : ""}</p><button class="btn gold" type="button" data-ans="1">承認する</button> <button class="btn line" type="button" data-ans="0">お断りする</button>`;
    else act = `<div class="sp-req"><label class="sp-f"><span>ひとこと（300字まで。どこで知ったか、何を話したいか）</span><textarea id="sp-note" rows="3" maxlength="300"></textarea></label>
      <button class="btn gold" type="button" id="sp-go"${left ? "" : " disabled"}>つながりを申請する</button><span class="sp-fine">今月あと${left}件</span></div>`;
    shell("", `<p class="sp-back"><a href="javascript:history.back()">← 戻る</a></p>
      <article class="panel sp-prof"><div class="sp-card-top">${avatar(p)}<div class="sp-who"><h2>${esc(p.name)}${p.verified ? `<span class="sp-ver" title="運営が所属を確かめました">確認済み</span>` : ""}</h2>
        <small>${esc([p.org, p.title].filter(Boolean).join("　"))}</small></div></div>
        ${g ? `<span class="sp-grp g-${esc(p.grp)}">${esc(g.name)}</span>` : ""}
        ${p.headline ? `<p class="sp-hl big">${esc(p.headline)}</p>` : ""}
        ${CFG.axes.map(a => { const ids = (p.labels || []).filter(x => LABEL[x] && LABEL[x].axis === a.id); return ids.length ? `<div class="sp-axrow"><p>${esc(a.name)}</p><div class="sp-lbs">${chips(ids, a.id === "seek" ? "seek" : "")}</div></div>` : ""; }).join("")}
        ${p.about ? `<div class="sp-about">${esc(p.about).replace(/\n/g, "<br>")}</div>` : ""}
        ${p.url ? `<p class="sp-url"><a href="${esc(p.url)}" target="_blank" rel="noopener nofollow ugc">${esc(p.url)}</a></p>` : ""}
        <p class="sp-fine">最後に使った日 ${ago(p.seen_at)}</p>
        <div class="sp-actions">${act}</div><p class="sp-msg" id="sp-p-msg" role="status"></p>
      </article>
      ${p.me ? "" : `<details class="sp-safety"><summary>ブロック・運営に知らせる</summary>
        <p class="sp-fine">ブロックすると、お互いに検索に出なくなり、申請もメッセージも届かなくなります。相手には知らせません。</p>
        <button class="btn line small" type="button" id="sp-blk">ブロックする</button>
        <div class="sp-rep"><p>運営に知らせる</p><select id="sp-rr"><option value="">理由を選ぶ</option><option value="spam">同じ文面の大量の送信</option><option value="sales">しつこい営業・勧誘</option><option value="harass">いやがらせ・不快な言葉</option><option value="fake">プロフィールが偽り</option><option value="other">そのほか</option></select>
          <textarea id="sp-rb" rows="3" maxlength="1000" placeholder="あったこと（任意）"></textarea><button class="btn line small" type="button" id="sp-rep">運営に知らせる</button><span class="sp-msg" id="sp-rep-msg" role="status"></span></div></details>`}`);
    const msg = $("#sp-p-msg");
    const go = $("#sp-go"); if (go) go.onclick = async () => {
      go.disabled = true; msg.classList.remove("bad"); msg.textContent = "送っています…";
      try { const d = await rpc("space_request", {p_to: id, p_note: $("#sp-note").value}); if (!d || d.error) { go.disabled = false; return fail(msg, d); }
        await loadMe(); toast(d.accepted ? "つながりました" : "申請を送りました"); profileView(id); } catch(e) { go.disabled = false; fail(msg); }
    };
    $$("[data-ans]").forEach(b => b.onclick = () => answer(l.id, b.dataset.ans === "1", () => profileView(id)));
    const wd = $("#sp-wd"); if (wd) wd.onclick = async () => { wd.disabled = true; try { await rpc("space_withdraw", {p_link: l.id}); await loadMe(); toast("取り下げました"); profileView(id); } catch(e) { wd.disabled = false; } };
    const blk = $("#sp-blk"); if (blk) blk.onclick = async () => { blk.disabled = true; try { await rpc("space_block", {p_id: id, p_on: true}); await loadMe(); toast("ブロックしました"); location.hash = "#find"; } catch(e) { blk.disabled = false; } };
    const rep = $("#sp-rep"); if (rep) rep.onclick = async () => {
      const m = $("#sp-rep-msg"); m.classList.remove("bad"); const why = $("#sp-rr").value; if (!why) return fail(m, {error: "reason"});
      rep.disabled = true;
      try { const d = await rpc("space_report", {p_id: id, p_reason: why, p_body: $("#sp-rb").value}); if (!d || d.error) { rep.disabled = false; return fail(m, d); } m.textContent = "運営に知らせました。確かめて、必要なら対応します。"; }
      catch(e) { rep.disabled = false; fail(m); }
    };
  }
  async function answer(link, ok, after){
    try { await rpc("space_answer", {p_link: link, p_accept: ok}); await loadMe(); toast(ok ? "承認しました。メッセージが使えます" : "お断りしました"); after(); } catch(e) { toast("うまくいきませんでした"); }
  }

  // ---------------------------------------------------------------- つながり
  async function linksView(){
    shell("links", `<p class="sp-fine">読み込んでいます…</p>`);
    let d; try { d = await rpc("space_links_list"); } catch(e) { d = null; }
    if (!d || d.error) return shell("links", `<p class="sp-msg bad">読み込めませんでした。</p>`);
    const row = (p, inner) => `<div class="sp-li">${avatar(p)}<div class="sp-li-b"><a href="#p/${esc(p.id)}"><b>${esc(p.name)}</b></a>${p.verified ? `<span class="sp-ver">確認済み</span>` : ""}
      <small>${esc([p.org, GROUP[p.grp] && GROUP[p.grp].name].filter(Boolean).join("　"))}</small>${inner}</div></div>`;
    shell("links", `
      <section class="sp-sec"><h2>届いた申請 <span class="sp-n">${d.incoming.length}</span></h2>${d.incoming.length ? d.incoming.map(p => row(p,
        `${p.note ? `<p class="sp-note">${esc(p.note)}</p>` : ""}<div class="sp-actions"><button class="btn gold small" data-a="${p.link_id}" data-ok="1">承認する</button><button class="btn line small" data-a="${p.link_id}" data-ok="0">お断りする</button><span class="sp-fine">${when(p.at)}</span></div>`)).join("")
        : `<p class="sp-fine">いまはありません。</p>`}</section>
      <section class="sp-sec"><h2>つながっている方 <span class="sp-n">${d.connected.length}</span></h2>${d.connected.length ? d.connected.map(p => row(p,
        `<div class="sp-actions"><a class="btn small" href="#m/${p.link_id}">メッセージ${p.unread ? `<span class="sp-badge">${p.unread}</span>` : ""}</a><span class="sp-fine">${when(p.at)}</span></div>`)).join("")
        : `<p class="sp-fine">まだいません。<a href="#find">さがす</a>から、気になる方に申請してみてください。</p>`}</section>
      <section class="sp-sec"><h2>送った申請 <span class="sp-n">${d.outgoing.length}</span></h2>${d.outgoing.length ? d.outgoing.map(p => row(p,
        `<div class="sp-actions"><span class="sp-st">承認を待っています</span><button class="btn line small" data-wd="${p.link_id}">取り下げる</button></div>`)).join("")
        : `<p class="sp-fine">いまはありません。今月はあと${me.limits ? Math.max(0, me.limits.req_month - me.used_month) : 0}件送れます。</p>`}</section>`);
    $$("[data-a]").forEach(b => b.onclick = () => { b.disabled = true; answer(+b.dataset.a, b.dataset.ok === "1", linksView); });
    $$("[data-wd]").forEach(b => b.onclick = async () => { b.disabled = true; try { await rpc("space_withdraw", {p_link: +b.dataset.wd}); await loadMe(); linksView(); } catch(e) { b.disabled = false; } });
  }

  // ---------------------------------------------------------------- メッセージ
  function stopPoll(){ if (poll) { clearInterval(poll); poll = null; } }
  async function threadView(link){
    shell("links", `<p class="sp-fine">読み込んでいます…</p>`);
    let d; try { d = await rpc("space_thread", {p_link: link, p_after: 0}); } catch(e) { d = null; }
    if (!d || d.error) return shell("links", `<section class="panel"><p>${esc((d && ERR[d.error]) || "読み込めませんでした。")}</p><a href="#links">つながりに戻る</a></section>`);
    const o = d.other || {};
    shell("links", `<div class="sp-chat"><div class="sp-chat-h"><a href="#links" aria-label="つながりに戻る">←</a>${avatar(o)}<a href="#p/${esc(o.id)}"><b>${esc(o.name)}</b></a><small>${esc(o.org || "")}</small></div>
      <div class="sp-log" id="sp-log" aria-live="polite"></div>
      <form class="sp-say" id="sp-say"><textarea id="sp-body" rows="2" maxlength="2000" placeholder="メッセージを書く（Ctrl＋Enter で送る）" aria-label="メッセージ"></textarea><button class="btn gold" type="submit">送る</button></form>
      <p class="sp-fine">メールアドレスや電話番号は、必要になるまで書かないでください。困ったときは、相手のページからブロック・運営に知らせることができます。</p>
      <p class="sp-msg" id="sp-say-msg" role="status"></p></div>`);
    let last = 0;
    const log = $("#sp-log");
    const add = items => {
      if (!items.length) return;
      const near = log.scrollHeight - log.scrollTop - log.clientHeight < 80 || !last;
      log.insertAdjacentHTML("beforeend", items.map(m => `<div class="sp-m${m.mine ? " mine" : ""}"><p>${esc(m.body).replace(/\n/g, "<br>")}</p><small>${when(m.at)}${m.mine && m.read ? " 既読" : ""}</small></div>`).join(""));
      last = Math.max(last, ...items.map(m => m.id));
      if (near) log.scrollTop = log.scrollHeight;
    };
    add(d.items);
    if (!d.items.length) log.innerHTML = `<p class="sp-fine sp-first">つながりました。最初のメッセージを送ってみましょう。</p>`;
    const pull = async () => { try { const n = await rpc("space_thread", {p_link: link, p_after: last}); if (n && n.items && n.items.length) { const f = $(".sp-first", log); if (f) f.remove(); add(n.items); } } catch(e) {} };
    poll = setInterval(() => { if (!document.hidden) pull(); }, 15000);
    const ta = $("#sp-body");
    ta.addEventListener("keydown", e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $("#sp-say").requestSubmit(); } });
    $("#sp-say").onsubmit = async e => {
      e.preventDefault(); const m = $("#sp-say-msg"); m.classList.remove("bad"); m.textContent = "";
      const body = ta.value.trim(); if (!body) return;
      const b = e.target.querySelector("button"); b.disabled = true;
      try {
        const r = await rpc("space_send", {p_link: link, p_body: body});
        if (r && r.error === "cap") { m.textContent = "今日送れる数の上限に達しました。明日また送れます。"; m.classList.add("bad"); }
        else if (!r || r.error) fail(m, r);
        else { ta.value = ""; const f = $(".sp-first", log); if (f) f.remove(); await pull(); }
      }
      catch(err) { fail(m); }
      b.disabled = false; ta.focus();
    };
  }

  // ---------------------------------------------------------------- 見た人
  async function viewersView(){
    if (!me.limits || !me.limits.viewers) return shell("viewers", `<p>自分のページを見た人は、会員プランで見られます。</p>`);
    shell("viewers", `<p class="sp-fine">読み込んでいます…</p>`);
    let d; try { d = await rpc("space_viewers"); } catch(e) { d = null; }
    if (!d || d.error) return shell("viewers", `<p class="sp-msg bad">読み込めませんでした。</p>`);
    shell("viewers", `<h2 class="sp-h">この30日に、あなたのページを見た方</h2>${d.items.length ? `<div class="sp-grid">${d.items.map(p => card(p, `<span class="sp-fine">${when(p.at)}</span>`)).join("")}</div>`
      : `<p class="sp-fine">まだいません。ひとことと「求めていること」を書いておくと、見つけてもらいやすくなります。</p>`}`);
  }

  // ---------------------------------------------------------------- 道順
  async function loadMe(){ me = await rpc("space_me"); return me; }
  async function route(){
    if (!A || !A.user) return needLogin();
    if (!me) { try { await loadMe(); } catch(e) { return gate(`<h2>読み込めませんでした</h2><p>時間をおいて、もう一度開いてください。</p>`); } }
    if (!me || me.error === "login") return needLogin();
    if (me.suspended) return gate(`<h2>いまは使えません</h2><p>決まりに反するふるまいの知らせがあったため、運営が利用を止めています。<a href="${ROOT}contact/">お問い合わせ</a>からご連絡ください。</p>`);
    if (!me.profile && !me.tier) return needPlan();
    if (!me.profile) return profileForm(true);
    const h = location.hash.replace(/^#/, "");
    if (!me.tier && h !== "me") return needPlan();
    if (h.startsWith("p/")) return profileView(h.slice(2));
    if (h.startsWith("m/")) return threadView(+h.slice(2));
    if (h === "links") return linksView();
    if (h === "viewers") return viewersView();
    if (h === "me") return profileForm(false);
    return findView();
  }
  window.addEventListener("hashchange", route);
  (async () => {
    if (A && A.ready) { try { await A.ready; } catch(e) {} }
    route();
    if (A) A.onChange(() => { me = null; route(); });
  })();
})();
