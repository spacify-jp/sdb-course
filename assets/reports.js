// 業界別レポート（reports/、reports/read/）と、予約・待機リスト（waitlist/）の画面。scripts/reports.py が作るページで使う
(function(){
  const $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]));
  const ROOT = document.body.dataset.root || "./";
  const PAGE = document.body.dataset.page;
  const SB = "https://zwzmcagvyjtxgtvegcxn.supabase.co", KEY = "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8";
  const A = () => window.S2D && S2D.auth;
  const q = new URLSearchParams(location.search);

  async function call(fn, body){
    const sb = await A().client();
    const {data, error} = await sb.functions.invoke(fn, {body});
    if (error) { let m = ""; try { m = (await error.context.json()).error; } catch(e) {} throw new Error(m || error.message); }
    return data;
  }
  function loginFirst(){ location.href = ROOT + "login/?next=reports/"; }

  if (PAGE === "reports") {
    const say = (t, bad) => { const p = $("#rp-msg"); if (p) { p.textContent = t; p.style.color = bad ? "var(--ng)" : ""; } };
    if (q.get("done")) say(q.get("done") === "1" ? "お申し込みありがとうございます。個人版の会員になりました。各レポートの「本文を読む」から読めます。" : "お支払いが済みました。「本文を読む」から読めます。反映まで少し時間がかかることがあります。");
    const go = (body) => async (ev) => {
      const b = ev.currentTarget;
      if (!A()) return;
      await A().ready;
      if (!A().user) return loginFirst();
      $$("[data-sub]").forEach(x => x.disabled = true); say("Stripe のお支払いの画面を開いています…");
      try { const d = await call("stripe-checkout", Object.assign({course: "report", back: location.origin + location.pathname, aff: window.S2D.store.affCode ? window.S2D.store.affCode() : ""}, body(b))); location.href = d.url; }
      catch(e) { say(e.message === "already" ? "すでに読めるようになっています。「本文を読む」からどうぞ。" : "開けませんでした。時間をおいて、もう一度お試しください。", true); $$("[data-sub]").forEach(x => x.disabled = false); }
    };
    $$("[data-sub]").forEach(b => b.onclick = go(x => ({plan: x.dataset.sub})));
    // 1業界の買い切り（data-buy）は 2026-12-15 に受付を終了し、2026-12-16 にボタンのつなぎも外した（佐藤さんの指示）
  }

  // レポートの本文を読む画面（reports/read/）は、2026-12-10 から assets/report-read.js（学習画面と同じ形）

  // その業界で働く人が、名乗って全文を受け取る（reports/request/?id=。2026-12-16。supabase/reports.sql の report_request）
  if (PAGE === "report-request") {
    const F = window.REPORT_FREE || {}, id = (q.get("id") || "").toLowerCase(), it = F[id];
    const msg = (t, bad) => { const p = $("#rq-msg"); p.textContent = t; p.style.color = bad ? "var(--ng)" : ""; };
    const readUrl = ROOT + "reports/read/?id=" + encodeURIComponent(id);
    if (!it) { $("#rq-title").textContent = "受け取れるレポートが見つかりません"; $("#rq-who").innerHTML = `<a href="${ROOT}reports/">業界・市場レポートの一覧へ</a>`; return; }
    $("#rq-title").textContent = it.title;
    $("#rq-who").textContent = it.who + "は、無料の登録（メールアドレスだけ）と会社名で、全文を読み、PDFで保存できます。";
    $("#rq-check").textContent = it.check;
    const done = () => { $("#rq-form").hidden = true; $("#rq-msg").insertAdjacentHTML("beforebegin", `<p style="margin:12px 0 0"><a class="btn gold" href="${readUrl}">全文を読む</a></p><p style="font-size:13px;margin:8px 0 0">読む画面の「印刷・PDFで保存」から、PDFにできます。</p>`); };
    const start = async () => {
      if (!A()) { msg("読み込めませんでした。ページを読み直してください。", true); return; }
      await A().ready;
      if (!A().user) {
        const next = "reports/request/?id=" + id;
        $("#rq-msg").insertAdjacentHTML("beforebegin", `<p style="margin:4px 0 0"><a class="btn gold" href="${ROOT}login/?next=${encodeURIComponent(next)}">無料で登録・ログインする</a></p><p style="font-size:13px;margin:8px 0 0">メールアドレスに届くリンクか6桁の番号で登録できます。パスワードは要りません。</p>`);
        return;
      }
      try {
        const sb = await A().client();
        const {data} = await sb.from("report_requests").select("report_id").eq("report_id", id).maybeSingle();
        if (data) { msg("受け取り済みです。"); return done(); }
      } catch(e) {}
      $("#rq-form").hidden = false;
      $("#rq-send").onclick = async () => {
        const company = $("#rq-company").value.trim(), dept = $("#rq-dept").value.trim(), agree = $("#rq-agree").checked;
        if (!company) return msg("会社名・団体名を入れてください。", true);
        if (!agree) return msg("この業界で働いていることを確かめて、印を付けてください。", true);
        $("#rq-send").disabled = true; msg("受け取っています…");
        try {
          const sb = await A().client();
          const {data, error} = await sb.rpc("report_request", {p_report: id, p_company: company, p_dept: dept || null, p_agree: agree});
          if (error || data !== "ok") throw new Error((error && error.message) || data);
          msg("受け取りました。"); done();
        } catch(e) { $("#rq-send").disabled = false; msg("受け取れませんでした。時間をおいて、もう一度お試しください。", true); }
      };
    };
    start();
  }

  if (PAGE === "waitlist") {
    const W = window.WAITLIST || {}, pid = (q.get("p") || "").toLowerCase();
    let it = W[pid];
    if (!it && /^report-[a-z0-9-]{2,30}$/.test(pid)) it = {title: "業界別 衛星データ利活用レポート（" + ((window.INDUSTRY_NAMES || {})[pid.slice(7)] || pid.slice(7)) + "）", lead: "要約版ができたらお知らせします。"};   // 業界の名前で出す（id のままだと agri などと出ていた。2026-12-15）
    if (!it && pid === "report") it = {title: "業界別 衛星データ利活用レポート", lead: "最初の業界の要約版ができたらお知らせします。"};
    if (!it) { $("#wl-box").innerHTML = `<p style="margin:0">受け付けている商品が見つかりません。<a href="${ROOT}">トップへ</a></p>`; return; }
    $("#wl-title").textContent = it.title; $("#wl-lead").textContent = it.lead || "";
    // もう公開した商品（open: [行き先, ボタンの文]）は、登録の欄を出さずに行き先へ案内する（成長の打ち手 2026-12-16 0時）
    if (Array.isArray(it.open) && /^[a-z0-9\/#?=&_-]+$/.test(it.open[0] || "")) {
      $$("#wl-box .field, #wl-box > p:not(#wl-lead)").forEach(e => e.remove());
      const a = document.createElement("a"); a.className = "btn gold"; a.href = ROOT + it.open[0]; a.textContent = it.open[1] || "見る";
      const p = document.createElement("p"); p.style.margin = "4px 0 0"; p.appendChild(a); $("#wl-box").appendChild(p);
      return;
    }
    if (it.fine && $("#wl-fine")) $("#wl-fine").firstChild.textContent = it.fine + "（";
    $("#wl-send").onclick = () => {
      const mail = $("#wl-mail").value.trim(), note = $("#wl-note").value.trim(), msg = $("#wl-msg");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { msg.textContent = "メールアドレスを確かめてください。"; return; }
      const btn = $("#wl-send"); btn.disabled = true;
      fetch(SB + "/rest/v1/waitlist", {method: "POST", headers: {apikey: KEY, "Content-Type": "application/json", Prefer: "return=minimal"},
        body: JSON.stringify({product: pid, email: mail, note: note || null})})
      .then(r => { if (!r.ok && r.status !== 409) throw 0; $("#wl-box").innerHTML = "<p style='margin:0'></p>"; $("#wl-box p").textContent = it.done || "登録しました。できたときに1回だけお知らせします。"; })
      .catch(() => { btn.disabled = false; msg.textContent = "登録できませんでした。時間をおいてもう一度お試しください。"; });
    };
  }
})();

// PDF 版の販売（shop/pdf/）。ログインした人が申し込み、注文の一覧から透かし入りの PDF を取り直せる
(function(){
  if (document.body.dataset.page !== "shop-pdf") return;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]));
  const ROOT = document.body.dataset.root || "./", A = window.S2D && S2D.auth, q = new URLSearchParams(location.search);
  const box = $("#pdf-box"), say = (t, bad) => { const p = $("#pdf-msg"); p.textContent = t; p.style.color = bad ? "var(--ng)" : ""; };
  if (!A) return;
  (async () => {
    await A.ready;
    if (!A.user) { box.innerHTML = `<p style="margin:0 0 10px">お申し込みには、メールアドレスでのログインが要ります（パスワードは要りません）。</p><a class="btn gold" href="${ROOT}login/?next=shop/pdf/">ログインして申し込む</a>`; return; }
    const sb = await A.client();
    const {data: orders} = await sb.from("pdf_orders").select("order_no,status,file_path,created_at,name").order("created_at", {ascending: false});
    const list = orders || [];
    let html = "";
    if (q.get("done") && !list.length) html += `<p style="margin:0 0 12px">受け付けました。透かしを入れたPDFを作っています。できたらメールでお送りし、このページにも出ます（多くの場合1時間以内）。</p>`;
    if (list.length) {
      html += `<h3 style="margin:0 0 8px">ご注文</h3><ul style="margin:0 0 14px;padding-left:18px">` + list.map(o => `<li>${esc(o.order_no)}（${esc(o.created_at.slice(0, 10))}、${esc(o.name)} 様）　${o.status === "sent" && o.file_path ? `<button class="btn line" type="button" data-dl="${esc(o.file_path)}">ダウンロード</button>` : o.status === "pending" ? "作成中です。少しお待ちください" : "お問い合わせください"}</li>`).join("") + `</ul>`;
    }
    // 2026-12-15 から、PDF版は会員プラン（月額1,480円）に含む。単品の販売は終了（前に買った方の取り直しは上の一覧から）
    const member = A.member || (A.isMemberOf && A.isMemberOf("sdb"));
    if (!list.length && member) {
      html += `<div class="field"><span>透かしに入れるお名前（40字まで）</span><input id="pdf-name" maxlength="40" autocomplete="name" style="width:100%" placeholder="たとえば 佐藤 太郎"></div>
      <p style="margin:12px 0 0"><button class="btn gold" id="pdf-get" type="button">会員の特典として受け取る</button></p>
      <p style="font-size:12px;color:var(--muted);margin:8px 0 0">お名前は各ページの下の余白に「○○ 様 専用」と小さく入ります。できたらメールでお送りし、このページにも出ます（多くの場合1時間以内）。1人1回です。</p>`;
    } else if (!list.length) {
      html += `<p style="margin:0 0 10px">PDF版は<b>会員プラン（月額1,480円・税込）</b>に含まれています。会員になると、透かし入りの PDF を追加の料金なしで受け取れます。</p><a class="btn gold" href="${ROOT}my/plan/">会員プランを見る</a>`;
    }
    box.innerHTML = html;
    box.querySelectorAll("[data-dl]").forEach(b => b.onclick = async () => {
      const {data, error} = await sb.storage.from("pdf-orders").createSignedUrl(b.dataset.dl, 600, {download: true});
      if (error || !data) return say("ダウンロードの準備ができませんでした。時間をおいてもう一度お試しください。", true);
      location.href = data.signedUrl;
    });
    if ($("#pdf-get")) $("#pdf-get").onclick = async () => {
      const name = $("#pdf-name").value.trim();
      if (!name) return say("透かしに入れるお名前を書いてください。", true);
      $("#pdf-get").disabled = true; say("受け付けています…");
      try {
        const {data, error} = await sb.rpc("pdf_member_order", {p_name: name});
        if (error) throw error;
        if (data && data.error) throw new Error(data.error);
        location.href = location.pathname + "?done=1";
      } catch(e) { $("#pdf-get").disabled = false; say(e.message === "member" ? "会員の方だけが受け取れます。" : e.message === "already" ? "すでに受け取りの手続きが済んでいます。ページを読み直してください。" : "受け付けられませんでした。時間をおいて、もう一度お試しください。", true); }
    };
  })();
})();
