// 紹介パートナーのページ（my/partner/、data-page="partner"。2026-12-14）
// パートナー本人だけが、自分のリンク・コード・数（来た人は機械を除いた人だけ）・報酬と、Stripe での受け取りの設定を見る。
// 数は supabase/affiliate.sql の affiliate_me、受け取りの設定は Edge Function affiliate（onboard / dashboard / status）
(function(){
  if (document.body.dataset.page !== "partner") return;
  const ROOT = document.body.dataset.root || "./";
  const A = window.S2D && window.S2D.auth;
  const box = document.querySelector("#pt-body");
  const $ = s => document.querySelector(s);
  const esc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const yen = n => Number(n || 0).toLocaleString("ja-JP") + "円";
  const day = s => { const d = new Date(s); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
  const KIND = {subscription: "会員プラン（月額・年額）", buyout: "買い切り", exam: "受験料", pdf: "PDF版", report: "業界別レポート"};
  const STATUS = {pending: "送金待ち", paid: "送金済み", void: "対象外（返金など）"};
  const say = (t, bad) => { const p = $("#pt-msg"); if (p) { p.textContent = t; p.style.color = bad ? "var(--ng)" : ""; } };
  async function call(action){
    const sb = await A.client();
    const {data, error} = await sb.functions.invoke("affiliate", {body: {action}});
    if (error) { let m = ""; try { m = (await error.context.json()).error; } catch(e) {} throw new Error(m || error.message); }
    return data;
  }

  async function render(){
    if (!A || !A.user) {
      box.innerHTML = `<section class="panel"><h2>紹介パートナーのページ</h2><p>メールアドレスでログインすると、その場で紹介パートナーに申し込めます（パスワードは要りません）。すでにパートナーの方も、登録したメールアドレスでログインしてください。</p><a class="btn gold" href="${ROOT}login/?next=${encodeURIComponent("my/partner/")}">ログインする</a>
        <p style="margin:12px 0 0;font-size:13.5px"><a href="${ROOT}partner/">紹介パートナー（アフィリエイト）プログラムについて</a></p></section>`;
      return;
    }
    box.innerHTML = `<section class="panel"><p>読み込んでいます…</p></section>`;
    let me = null;
    try { const sb = await A.client(); const r = await sb.rpc("affiliate_me"); if (r.error) throw r.error; me = r.data; } catch(e) {}
    if (!me) { applyForm(); return; }
    const url = "https://satellite-to-decision.com/?aff=" + me.code;
    const intro = me.intro_until ? `${day(me.intro_until)}までのお支払いは<b>${me.intro_rate_pct}%</b>` : `紹介した方の最初のお支払いから${me.intro_months}か月は<b>${me.intro_rate_pct}%</b>`;
    const rest = me.months == null ? "続くかぎりずっと" : me.months === 0 ? "最初の1回だけ" : `最初のお支払いから${me.months}か月まで`;
    const recv = me.payouts_ready
      ? `<p>受け取りの設定は済んでいます。報酬は、お支払いから${me.hold_days}日たって返金などがなければ、自動であなたの Stripe の口座に送られ、Stripe から登録した銀行口座へ振り込まれます。</p>
         <button class="btn line" type="button" id="pt-dash">送金と振り込みの記録を見る（Stripe）</button>`
      : `<p>報酬を受け取るには、決済サービスの Stripe の画面で、本人確認と受け取りの銀行口座を登録してください（5〜10分ほど）。登録の前に付いた報酬も、登録が済めば送られます。</p>
         <button class="btn gold" type="button" id="pt-onboard">${me.account ? "登録の続きをする" : "受け取りの口座を登録する"}</button>${me.account ? ` <button class="btn line" type="button" id="pt-check">登録が済んだか確かめる</button>` : ""}`;
    box.innerHTML = `<section class="panel"><h2>${esc(me.name)} さんの紹介パートナーのページ</h2>
      ${me.active ? "" : me.self_signup && !me.sales ? `<p class="soon-note">お申し込みを受け付けました。内容を確かめています。使えるようになったら、このページでリンクが有効になります（受け取りの口座は先に登録できます）。</p>` : `<p class="soon-note">いまは紹介を受け付けていません（止めています）。すでに付いた報酬は送られます。</p>`}
      <p style="margin:-4px 0 8px;font-size:14px">あなたの紹介のリンク</p>
      <div class="row" style="gap:8px;flex-wrap:wrap"><input id="pt-url" readonly value="${url}" style="flex:1;min-width:220px" onclick="this.select()"><button type="button" class="btn" id="pt-copy">コピー</button></div>
      <p style="margin:10px 0 0;font-size:14px">紹介のコード　<b style="font-size:18px;letter-spacing:.05em">${esc(me.code)}</b>（申し込みの画面の「特典コード」に入れても、あなたの紹介になります。初めての方は初回が${me.discount_pct}%引き）</p>
      <p style="margin:10px 0 0;font-size:13.5px">報酬は、${intro}、そのあとは<b>${me.rate_pct}%</b>（${rest}）。お支払い額（税込・割引のあとの額）に対して計算します。</p>
      <p class="soon-note" style="margin:12px 0 0">投稿には、紹介料を受け取っていることが分かるように「PR」「広告」などを必ず入れてください（たとえば投稿の最初に「#PR」）。<a href="${ROOT}partner/#rules">守っていただくこと</a></p>
    </section>
    <section class="panel"><h2>受け取りの設定</h2>${recv}<p id="pt-msg" role="status" style="font-size:13px;margin:8px 0 0"></p></section>
    <section class="panel"><h2>あなたの紹介の数</h2>
      <table class="plan-terms"><tbody>
        <tr><th>来た人（この28日）</th><td>${me.visits_28d}人（これまでに${me.visits}人）</td></tr>
        <tr><th>ログインの登録をした人</th><td>${me.signups}人</td></tr>
        <tr><th>購入した人</th><td>${me.buyers}人（お支払い ${me.sales}件、合わせて${yen(me.amount)}）</td></tr>
        <tr><th>報酬（送金待ち）</th><td>${yen(me.pending)}</td></tr>
        <tr><th>報酬（送金済み）</th><td>${yen(me.paid)}</td></tr>
      </tbody></table>
      <p style="margin:8px 0 0;font-size:12.5px;color:var(--muted)">来た人は、あなたのリンクから初めてこのサイトに来て、画面を操作した人の数です。検索エンジンなどの機械のアクセスは数えません。2026年12月13日から数えています。お名前やメールアドレスなど、だれが買ったかは表示しません。</p>
    </section>
    <section class="panel"><h2>報酬の明細（新しい順に30件）</h2>
      ${me.recent.length ? `<table class="plan-terms"><thead><tr><th>日付</th><th>種類</th><th>お支払い</th><th>報酬</th><th>状態</th></tr></thead><tbody>${me.recent.map(x =>
        `<tr><td>${day(x.at)}</td><td>${esc(KIND[x.kind] || x.kind)}</td><td>${yen(x.amount)}</td><td>${yen(x.commission)}</td><td>${esc(STATUS[x.status] || x.status)}${x.status === "pending" ? `<br><small>${day(x.available_at)}以降に送金</small>` : ""}</td></tr>`).join("")}</tbody></table>`
        : `<p>まだありません。</p>`}
    </section>`;
    $("#pt-copy").onclick = () => { const i = $("#pt-url"); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(() => say("リンクをコピーしました"), () => { document.execCommand("copy"); say("リンクをコピーしました"); }); };
    const go = (id, action) => { const b = $(id); if (b) b.onclick = async () => { b.disabled = true; say("Stripe の画面を開いています…");
      try { const d = await call(action); location.href = d.url; } catch(e) { say("開けませんでした。時間をおいて、もう一度お試しください。", true); b.disabled = false; } }; };
    go("#pt-onboard", "onboard"); go("#pt-dash", "dashboard");
    const ck = $("#pt-check"); if (ck) ck.onclick = async () => { ck.disabled = true;
      try { const d = await call("status"); if (d.ready) render(); else { say("まだ登録が済んでいません。「登録の続きをする」から残りを入れてください。"); ck.disabled = false; } } catch(e) { say("確かめられませんでした。", true); ck.disabled = false; } };
  }
  // パートナーでないログインした人：その場で申し込む（2026-12-14。supabase/affiliate.sql の affiliate_apply。既定はすぐ使える）
  function applyForm(){
    const sug = String((A.user.email || "").split("@")[0]).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    box.innerHTML = `<section class="panel"><h2>紹介パートナーに申し込む</h2>
      <p style="margin:-4px 0 12px">申し込むと、その場であなたの紹介のリンクとコードが使えるようになります。報酬の受け取りの口座（Stripe）は、このあと続けて登録できます。<a href="${ROOT}partner/">報酬と決まり</a></p>
      <div class="field"><span>表示の名前（発信で使っている名前）</span><input id="ap-name" type="text" maxlength="60" style="width:100%"></div>
      <div class="field" style="margin-top:12px"><span>紹介のコード（英大文字と数字、3〜20文字。リンクの最後と、特典コードの欄に入れる文字です）</span><input id="ap-code" type="text" maxlength="20" value="${esc(sug.length >= 3 ? sug : "")}" placeholder="たとえば SORA" style="max-width:240px;text-transform:uppercase"></div>
      <div class="field" style="margin-top:12px"><span>主に発信している場所の URL（X・YouTube・ブログ・note など）</span><input id="ap-url" type="url" maxlength="300" placeholder="https://" style="width:100%"></div>
      <label class="check" style="margin-top:12px"><input type="checkbox" id="ap-agree"> <span>紹介の投稿には「PR」「広告」などを必ず入れること、結果を約束する書き方をしないことなど、<a href="${ROOT}partner/#rules" target="_blank" rel="noopener">守っていただくこと</a>と<a href="${ROOT}terms/#partner" target="_blank" rel="noopener">利用規約 第14条の9</a>に同意します</span></label>
      <p style="margin:14px 0 0"><button class="btn gold" type="button" id="ap-go">申し込んでリンクを受け取る</button></p>
      <p id="pt-msg" role="status" style="font-size:13px;margin:8px 0 0"></p></section>`;
    $("#ap-go").onclick = async () => {
      const name = $("#ap-name").value.trim(), code = $("#ap-code").value.trim().toUpperCase(), url = $("#ap-url").value.trim();
      if (!name) return say("表示の名前を入れてください。", true);
      if (!/^[A-Z0-9]{3,20}$/.test(code)) return say("コードは英大文字と数字で3〜20文字にしてください。", true);
      if (!/^https?:\/\/\S+$/.test(url)) return say("発信している場所の URL を https:// から入れてください。", true);
      if (!$("#ap-agree").checked) return say("決まりへの同意にチェックを入れてください。", true);
      const b = $("#ap-go"); b.disabled = true; say("申し込んでいます…");
      try {
        const sb = await A.client(); const {data, error} = await sb.rpc("affiliate_apply", {p_code: code, p_name: name, p_url: url});
        if (error) throw error;
        if (data && data.error) { b.disabled = false; return say({code_taken: "そのコードは使われています。別のコードにしてください。", code_bad: "そのコードは使えません。別のコードにしてください。", url: "URL の形が違います。", name: "表示の名前を入れてください。"}[data.error] || "申し込めませんでした。", true); }
        await render();
        const o = $("#pt-onboard"); if (o) o.scrollIntoView({block: "center"});
      } catch(e) { b.disabled = false; say("申し込めませんでした。時間をおいて、もう一度お試しください。", true); }
    };
  }
  const start = async () => {
    if (A && A.ready) await A.ready;
    if (new URLSearchParams(location.search).get("done") === "1" && A && A.user) { try { await call("status"); } catch(e) {} }
    render();
  };
  start();
  if (A) A.onChange(() => render());
})();
