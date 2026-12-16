// ログインの画面。メールアドレスに、ログイン用のリンクと6桁の番号を送る。
(function(){
  const $ = s => document.querySelector(s);
  const esc = t => String(t || "").replace(/[<>&"]/g, "");
  const auth = window.S2D.auth;
  const ROOT = document.body.dataset.root || "./";
  const qs = new URLSearchParams(location.search);
  // 戻る先は、このサイトの中のページだけにする。?course=marketer や ?entry=… も残す
  // （残さないと、ほかの講座の申し込みや受験の画面から来た人が、検定対策講座の学習ページに戻されてしまう）
  // 「+」「*」も通す（2026-12-15）。URLSearchParams は空白を「+」にするので、AI に聞く（ai/?about=…&t=第1章 …&q=…）から
  // ログインした人が、学習ページに戻されて記事・ステップの札と書いた質問を失っていた
  const raw = qs.get("next") || "my/";
  const next = /^[a-z0-9_\-\/]*(\?[A-Za-z0-9_\-=&%.+*]*)?(#[A-Za-z0-9_\-\/]*)?$/i.test(raw) && !raw.startsWith("/") ? raw : "my/";
  const box = $("#login");
  const cameBack = location.hash.includes("access_token");   // メールのリンクから戻ってきた
  let email = "";

  function go(){ location.replace(ROOT + next); }
  function msg(t, bad){ const p = $("#lg-msg"); if (p) { p.textContent = t; p.style.color = bad ? "var(--ng)" : ""; } }
  function jp(err){
    const m = (err && (err.message || err.error_description)) || "";
    if (/rate|seconds|too many/i.test(m)) return "続けて送ったため、少し待つ必要があります。1分ほどしてから、もう一度お試しください。";
    if (/expired|invalid|otp/i.test(m)) return "番号が違うか、期限が切れています。もう一度メールを送ってください。";
    if (/email/i.test(m) && /valid/i.test(m)) return "メールアドレスの形が正しくありません。";
    return "うまくいきませんでした。時間をおいて、もう一度お試しください。";
  }

  function formEmail(){
    box.innerHTML = `<h2>ログイン・アカウント作成</h2>
      <p class="lg-lead">メールアドレスを入れてください。パスワードは使いません。はじめての方は、このままアカウントを作れます。</p>
      <form id="lg-f1" novalidate><label class="field"><span>メールアドレス</span><input type="email" id="lg-email" autocomplete="email" inputmode="email" required placeholder="you@example.com" value="${esc(email)}"></label>
      <button class="btn gold" type="submit" id="lg-send">次へ</button></form>
      <p id="lg-msg" role="status"></p>
      <p class="lg-fine">ログインしなくても、無料の範囲はこのブラウザの中に記録を残して学べます。</p>`;
    $("#lg-f1").onsubmit = async e => {
      e.preventDefault();
      email = $("#lg-email").value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg("メールアドレスの形が正しくありません。", true); return; }
      $("#lg-send").disabled = true; msg("確かめています…");
      let known = true;
      try {
        const sb = await auth.client();
        const {data, error} = await sb.rpc("email_registered", {p_email: email});
        if (!error) known = !!data;
      } catch(err) {}
      if (known) send(false); else formSignup();
    };
  }

  // はじめての方：アカウントを作る前の確認
  function formSignup(){
    box.innerHTML = `<h2>アカウントを作成します</h2>
      <p class="lg-lead"><b>${esc(email)}</b> は、まだ登録されていません。このアドレスでアカウントを作ると、ほかの端末でも学習の続きから始められます。作成は無料です。</p>
      <ul class="lg-list"><li>パスワードは使いません。ログインのたびに、メールで届くリンクか6桁の番号を使います</li><li>第3〜11章と模擬試験は、会員プラン（有料）のお申し込みのあとに使えます</li></ul>
      <label class="lg-agree"><input type="checkbox" id="lg-ok-pp"> <span><a href="${ROOT}terms/" target="_blank" rel="noopener">利用規約</a>と<a href="${ROOT}privacy/" target="_blank" rel="noopener">プライバシーポリシー</a>を読み、同意します</span></label>
      <button class="btn gold" type="button" id="lg-send" disabled>アカウントを作成して利用開始する</button>
      <p id="lg-msg" role="status"></p>
      <p class="lg-fine"><button type="button" class="linkish" id="lg-back">メールアドレスを入れ直す</button></p>`;
    $("#lg-ok-pp").onchange = e => { $("#lg-send").disabled = !e.target.checked; };
    $("#lg-back").onclick = formEmail;
    $("#lg-send").onclick = () => send(true);
  }

  async function send(isNew){
    const b = $("#lg-send"); if (b) b.disabled = true; msg("送っています…");
    try {
      const sb = await auth.client();
      const back = location.origin + location.pathname + "?next=" + encodeURIComponent(next);
      const {error} = await sb.auth.signInWithOtp({email, options: {emailRedirectTo: back, shouldCreateUser: true}});
      if (error) throw error;
      formCode(isNew);
    } catch(err) { msg(jp(err), true); if (b) b.disabled = false; }
  }

  function formCode(isNew){
    box.innerHTML = `<h2>${isNew ? "確認のメールを送りました" : "メールを送りました"}</h2>
      <p class="lg-lead"><b>${esc(email)}</b> に、${isNew ? "アカウント作成の確認" : "ログイン"}のメールを送りました。メールの中のリンクを押すか、6桁の番号をここに入れてください。</p>
      <form id="lg-f2" novalidate><label class="field"><span>6桁の番号</span><input type="text" id="lg-code" autocomplete="one-time-code" inputmode="numeric" maxlength="10" required placeholder="123456"></label>
      <button class="btn gold" type="submit" id="lg-ok">ログインする</button></form>
      <p id="lg-msg" role="status"></p>
      <p class="lg-fine">メールが届かないときは、迷惑メールのフォルダもご確認ください。<button type="button" class="linkish" id="lg-back">アドレスを入れ直す</button></p>`;
    $("#lg-back").onclick = formEmail;
    $("#lg-f2").onsubmit = async e => {
      e.preventDefault();
      const token = $("#lg-code").value.replace(/\D/g, "");
      if (token.length < 6) { msg("6桁の番号を入れてください。", true); return; }
      $("#lg-ok").disabled = true; msg("確かめています…");
      try {
        const sb = await auth.client();
        const {error} = await sb.auth.verifyOtp({email, token, type: "email"});
        if (error) throw error;
        msg("ログインしました。記録を合わせています…");
        await syncThenGo();
      } catch(err) { msg(jp(err), true); $("#lg-ok").disabled = false; }
    };
  }

  function signedIn(u){
    box.innerHTML = `<h2>ログインしています</h2><p class="lg-lead"><b>${(u.email || "").replace(/[<>&"]/g, "")}</b> でログインしています。</p>
      <p><a class="btn gold" href="${ROOT + next}">学習ページへ</a>　<button type="button" class="btn line" id="lg-out">ログアウト</button></p><p id="lg-msg" role="status"></p>`;
    $("#lg-out").onclick = async () => { msg("ログアウトしています…"); await auth.signOut(); formEmail(); msg("ログアウトしました。"); };
  }

  // ログインした直後：記録を取り込んでから、元のページへ戻る
  async function syncThenGo(){
    // ログインしたことを同期の側にも知らせるため、読み込み直して始め直す
    location.replace(location.pathname + "?next=" + encodeURIComponent(next) + "&in=1");
  }

  const errHash = new URLSearchParams(location.hash.slice(1));
  auth.ready.then(u => {
    if (u && qs.get("in") === "1") return go();
    if (u && cameBack) return go();
    if (u) return signedIn(u);
    formEmail();
    if (errHash.get("error_description")) msg("リンクの期限が切れているか、すでに使われています。もう一度メールを送ってください。", true);
  });
})();
