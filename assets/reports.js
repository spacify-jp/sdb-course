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
        el.innerHTML = `<p style="font-size:13px"><a href="${ROOT}reports/">← レポートの一覧</a></p><article class="prose report-body">${body}</article>
          <p class="note" style="margin-top:24px">ご購入者・会員の方の個人での利用に限ります。社内で共有するときは<a href="${ROOT}business/#quote">法人版</a>をご利用ください。<a href="${ROOT}feedback/?from=report-${esc(id)}">このレポートへのご意見</a></p>`;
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
