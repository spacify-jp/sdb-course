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
      $$("[data-sub],[data-buy]").forEach(x => x.disabled = true); say("Stripe のお支払いの画面を開いています…");
      try { const d = await call("stripe-checkout", Object.assign({course: "report", back: location.origin + location.pathname}, body(b))); location.href = d.url; }
      catch(e) { say(e.message === "already" ? "すでに読めるようになっています。「本文を読む」からどうぞ。" : "開けませんでした。時間をおいて、もう一度お試しください。", true); $$("[data-sub],[data-buy]").forEach(x => x.disabled = false); }
    };
    $$("[data-sub]").forEach(b => b.onclick = go(x => ({plan: x.dataset.sub})));
    $$("[data-buy]").forEach(b => b.onclick = go(x => ({plan: "buyout", item: x.dataset.buy})));
  }

  if (PAGE === "report-read") {
    const el = $("#rp-read"), id = (q.get("id") || "").toLowerCase();
    if (!/^[a-z0-9-]{2,30}$/.test(id)) { el.innerHTML = `<p>レポートが見つかりません。<a href="${ROOT}reports/">一覧へ</a></p>`; return; }
    (async () => {
      if (!A()) return;
      await A().ready;
      if (!A().user) { el.innerHTML = `<p>読むには<a href="${ROOT}login/?next=reports/">ログイン</a>してください。</p>`; return; }
      try {
        const body = await A().loadPaid("report-" + id);   // 本文は運営者が書いた HTML（月額の会員か、買った人にだけ表の側で渡る）
        el.innerHTML = `<p class="row" style="font-size:13px;gap:12px;flex-wrap:wrap"><a href="${ROOT}reports/">← レポートの一覧</a><button class="btn line small" type="button" id="rp-txt">テキストで保存（AI に読ませる用）</button></p><article class="prose report-body">${body}</article>
          <p class="note" style="margin-top:24px">ご購入者・会員の方の個人での利用に限ります。社内で共有するときは<a href="${ROOT}business/#quote">法人版</a>をご利用ください。<a href="${ROOT}feedback/?from=report-${esc(id)}">このレポートへのご意見</a></p>`;
        $("#rp-txt").onclick = () => {   // 本文をテキストにして保存する（本人の利用の範囲。規約 第14条の4）
          const art = el.querySelector(".report-body");
          const lines = [];
          art.querySelectorAll("h1,h2,h3,h4,p,li,tr,figcaption,blockquote").forEach(n => {
            if (n.closest("li") && n.tagName !== "LI") return;
            const t = n.tagName === "TR" ? [...n.children].map(c => c.innerText.trim()).join(" | ") : n.innerText.trim();
            if (!t) return;
            const h = {H1: "# ", H2: "## ", H3: "### ", H4: "#### ", LI: "- "}[n.tagName] || "";
            lines.push(h + t);
          });
          const txt = lines.join("\n\n") + "\n\n---\n出典：Satellite to Decision 業界別 衛星データ利活用レポート（" + id + "）。購入した本人の利用に限ります。\n";
          const u = URL.createObjectURL(new Blob([txt], {type: "text/markdown;charset=utf-8"}));
          const lk = document.createElement("a"); lk.href = u; lk.download = "report-" + id + ".md"; lk.click();
          setTimeout(() => URL.revokeObjectURL(u), 2000);
        };
      } catch(e) {
        el.innerHTML = `<p>このレポートは、個人版の会員か、このレポートを買った方が読めます。</p><p><a class="btn gold" href="${ROOT}reports/">個人版のお申し込みへ</a></p>`;
      }
    })();
  }

  if (PAGE === "waitlist") {
    const W = window.WAITLIST || {}, pid = (q.get("p") || "").toLowerCase();
    let it = W[pid];
    if (!it && /^report-[a-z0-9-]{2,30}$/.test(pid)) it = {title: "業界別 衛星データ利活用レポート（" + pid.slice(7) + "）", lead: "要約版ができたらお知らせします。"};
    if (!it && pid === "report") it = {title: "業界別 衛星データ利活用レポート", lead: "最初の業界の要約版ができたらお知らせします。"};
    if (!it) { $("#wl-box").innerHTML = `<p style="margin:0">受け付けている商品が見つかりません。<a href="${ROOT}">トップへ</a></p>`; return; }
    $("#wl-title").textContent = it.title; $("#wl-lead").textContent = it.lead || "";
    $("#wl-send").onclick = () => {
      const mail = $("#wl-mail").value.trim(), note = $("#wl-note").value.trim(), msg = $("#wl-msg");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { msg.textContent = "メールアドレスを確かめてください。"; return; }
      const btn = $("#wl-send"); btn.disabled = true;
      fetch(SB + "/rest/v1/waitlist", {method: "POST", headers: {apikey: KEY, "Content-Type": "application/json", Prefer: "return=minimal"},
        body: JSON.stringify({product: pid, email: mail, note: note || null})})
      .then(r => { if (!r.ok && r.status !== 409) throw 0; $("#wl-box").innerHTML = "<p style='margin:0'>登録しました。できたときに1回だけお知らせします。</p>"; })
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
    if (q.get("done") && !list.length) html += `<p style="margin:0 0 12px">お支払いありがとうございます。透かしを入れたPDFを作っています。できたらメールでお送りし、このページにも出ます（多くの場合1時間以内）。</p>`;
    if (list.length) {
      html += `<h3 style="margin:0 0 8px">ご注文</h3><ul style="margin:0 0 14px;padding-left:18px">` + list.map(o => `<li>${esc(o.order_no)}（${esc(o.created_at.slice(0, 10))}、${esc(o.name)} 様）　${o.status === "sent" && o.file_path ? `<button class="btn line" type="button" data-dl="${esc(o.file_path)}">ダウンロード</button>` : o.status === "pending" ? "作成中です。少しお待ちください" : "お問い合わせください"}</li>`).join("") + `</ul>`;
    }
    html += `<div class="field"><span>透かしに入れるお名前（40字まで）</span><input id="pdf-name" maxlength="40" autocomplete="name" style="width:100%" placeholder="例：佐藤 太郎"></div>
      <p style="margin:12px 0 0"><button class="btn gold" id="pdf-buy" type="button">1,980円で購入する</button></p>
      <p style="font-size:12px;color:var(--muted);margin:8px 0 0">ボタンを押すと Stripe のお支払いの画面に移ります。お名前は各ページの下の余白に「○○ 様 専用」と小さく入ります。</p>`;
    box.innerHTML = html;
    box.querySelectorAll("[data-dl]").forEach(b => b.onclick = async () => {
      const {data, error} = await sb.storage.from("pdf-orders").createSignedUrl(b.dataset.dl, 600, {download: true});
      if (error || !data) return say("ダウンロードの準備ができませんでした。時間をおいてもう一度お試しください。", true);
      location.href = data.signedUrl;
    });
    $("#pdf-buy").onclick = async () => {
      const name = $("#pdf-name").value.trim();
      if (!name) return say("透かしに入れるお名前を書いてください。", true);
      $("#pdf-buy").disabled = true; say("Stripe のお支払いの画面を開いています…");
      try {
        const {data, error} = await sb.functions.invoke("stripe-checkout", {body: {course: "pdf", plan: "buyout", name}});
        if (error) throw error;
        location.href = data.url;
      } catch(e) { $("#pdf-buy").disabled = false; say("開けませんでした。時間をおいて、もう一度お試しください。", true); }
    };
  })();
})();
