// 学習の記録の読み書きを、ここ1か所にまとめる。
// 今はこのブラウザの localStorage に保存する（運営者には送られない）。
// あとでログインと保存の外部サービス（Supabase、Firebase など）を入れるときは、
// このファイルの get / set / remove / keys だけを差し替える。画面の側は変えなくてよい。
(function(){
  const mem = {};   // localStorage が使えないとき（プライベートモードなど）の控え
  const ok = (() => { try { const k = "__s2d"; localStorage.setItem(k, "1"); localStorage.removeItem(k); return true; } catch(e) { return false; } })();
  const store = {
    // 値を読む。無ければ d を返す
    get(k, d){
      try { const v = ok ? localStorage.getItem(k) : mem[k]; const p = v == null ? null : JSON.parse(v); return p == null ? d : p; }
      catch(e) { return d; }
    },
    // 値を書く
    set(k, v){
      const s = JSON.stringify(v);
      try { if (ok) localStorage.setItem(k, s); else mem[k] = s; } catch(e) { mem[k] = s; }
      store._emit(k);
    },
    remove(k){ try { if (ok) localStorage.removeItem(k); delete mem[k]; } catch(e) {} store._emit(k); },
    // 名前が prefix で始まるキーの一覧
    keys(prefix){
      let ks = [];
      try { ks = ok ? Object.keys(localStorage) : Object.keys(mem); } catch(e) { ks = Object.keys(mem); }
      return ks.filter(k => !prefix || k.startsWith(prefix));
    },
    // prefix で始まる記録をすべて消す
    clear(prefix){ store.keys(prefix).forEach(k => store.remove(k)); },
    // 記録をまとめて書き出す・読み込む（端末を移るとき用）
    exportAll(){ const o = {}; store.keys("sdb-").forEach(k => { o[k] = store.get(k, null); }); return {app:"sdb-course", at:new Date().toISOString(), data:o}; },
    importAll(dump){ if (!dump || dump.app !== "sdb-course" || !dump.data) throw new Error("形式が違います"); Object.entries(dump.data).forEach(([k, v]) => { if (k.startsWith("sdb-")) store.set(k, v); }); },
    _subs: [],
    onChange(fn){ store._subs.push(fn); },
    _emit(k){ store._subs.forEach(fn => { try { fn(k); } catch(e) {} }); }
  };
  window.S2D = Object.assign(window.S2D || {}, {store});
  // 友だちの紹介のリンク（?ref=8文字）で来た人は、その番号を60日のあいだ覚えておく（申し込みのときに使う）
  try { const m = location.search.match(/[?&]ref=([0-9a-f]{8})(?:&|$)/); if (m) store.set("sdb-ref-v1", {c: m[1], at: Date.now()}); } catch(e) {}
  // 紹介パートナー（インフルエンサー）のリンク（?aff=コード。2026-12-14）。60日のあいだ覚え、申し込み（stripe-checkout・exam）に渡す。
  // あとから別のパートナーのリンクで来たら、新しいほうにする。ログインしていれば記録と一緒に保存され、パートナーのページの「登録した人」に数える
  try { const m = location.search.match(/[?&]aff=([A-Za-z0-9]{3,20})(?:&|$)/); if (m) store.set("sdb-aff-v1", {c: m[1].toUpperCase(), at: Date.now()}); } catch(e) {}
  store.affCode = () => { const r = store.get("sdb-aff-v1", null); return r && r.c && (Date.now() - r.at) < 60 * 864e5 ? r.c : ""; };
  // 本の巻末の特典コード（?code=BOOK1M）。会員プランの申し込みのときに使う。60日のあいだ覚えておく
  try { const m = location.search.match(/[?&]code=([A-Za-z0-9]{4,16})(?:&|$)/); if (m) store.set("sdb-code-v1", {c: m[1].toUpperCase(), at: Date.now()}); } catch(e) {}
  // はじめて来たときの入口（どの発信から来たか）。発信ごとの数字（運営の数字の画面 admin/）に使う。2026-12-10
  // ・覚えるのは「x」「youtube」のような経路の名前と、最初に開いたページの場所、リンクに付けた記事・動画の名前（utm_campaign）だけ。個人を見分ける情報は作らない
  // ・最初の1回だけ、経路の名前を Supabase の first_visits に送る（数を数えるため。だれの訪問かは持たない）
  // ・ログインした人は、学習記録と一緒に保存される（"sdb-" で始まるので）。登録・会員の経路を数えるのに使う
  // ・機械のアクセス（検索エンジンやリンクの安全確認の巡回、自動のブラウザ）は数えない（2026-12-12）。
  //   自動のブラウザの印（navigator.webdriver・Headless・bot などの名乗り）があれば送らない。
  //   人の操作（タップ・クリック・キー・ホイール。2026-12-13 からスクロールは数えない）が1回あってから送る。操作の前に離れた人は、次に来て操作したときに数える（p＝まだ送っていない）
  const isBot = () => { try { return !!navigator.webdriver || /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|fetch|scan|python|curl|wget|facebookexternalhit|embedly|quora|bingpreview|google-inspectiontool|chrome-lighthouse/i.test(navigator.userAgent || "") || !navigator.languages || navigator.languages.length === 0; } catch(e) { return true; } };
  const sendVisit = body => {
    // campaign の列がまだ無い Supabase では断られるので、そのときは列なしで送り直す
    const post = b => fetch("https://zwzmcagvyjtxgtvegcxn.supabase.co/rest/v1/first_visits", {method: "POST", keepalive: true,
      headers: {apikey: "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8", "Content-Type": "application/json", Prefer: "return=minimal"},
      body: JSON.stringify(b)});
    return (body.campaign ? post(body).then(r => { if (!r.ok) return post({src: body.src, landing: body.landing}); }) : post(body)).catch(() => {});
  };
  const visitWhenHuman = () => {
    if (isBot() || store.isInternal()) return;
    // スクロールは数えない（ページの読み込みや巡回の機械でも起きる）。本物の操作（isTrusted）・画面が見えている・開いて1秒たってから（2026-12-13）
    const EV = ["pointerdown", "keydown", "touchstart", "wheel"];
    const go = e => {
      if (!e || !e.isTrusted || document.visibilityState !== "visible" || performance.now() < 1000 || isBot()) return;
      EV.forEach(e => removeEventListener(e, go, true));
      const v = store.get("sdb-src-v1", null);
      if (!v || !v.p) return;
      const {p, ...rest} = v;
      store.set("sdb-src-v1", rest);
      sendVisit(v.c ? {src: v.s, landing: v.l, campaign: v.c} : {src: v.s, landing: v.l});
    };
    EV.forEach(e => addEventListener(e, go, {capture: true, passive: true}));
  };
  // 運営の人のブラウザ（2026-12-12 佐藤さん「俺のアクセスを換算しないで欲しい」）。sdb-internal-v1 があると、来た人（first_visits）と
  // 解答の記録（answer_log）を送らない。付け方：?internal=on で開く（外すのは ?internal=off）、または運営の数字の画面（admin/）を開く。
  // "sdb-" で始まるので、ログインしていれば記録と一緒に保存され、非公開のリポジトリの集計がこの人の登録・契約も数から外す
  try { const m = location.search.match(/[?&]internal=(on|off)(?:&|$)/); if (m) m[1] === "on" ? store.set("sdb-internal-v1", {at: Date.now()}) : store.remove("sdb-internal-v1"); } catch(e) {}
  store.isInternal = () => !!store.get("sdb-internal-v1", null);
  store.isBot = isBot;   // 解答の記録（learn/engine.js の logAnswers）も、機械なら送らない（2026-12-13）
  try {
    const cur = store.get("sdb-src-v1", null);
    if (cur && cur.p) visitWhenHuman();
    else if (!cur && !/^\/(?:sdb-course\/)?(admin|advisor|support)\//.test(location.pathname)) {   // 独自ドメインでは頭に sdb-course が無い（2026-12-13）
      const q = new URLSearchParams(location.search);
      const KNOWN = {line: "line", x: "x", twitter: "x", youtube: "youtube", yt: "youtube", note: "note", kindle: "book", book: "book", pdf: "book", mail: "mail", email: "mail", udemy: "udemy"};
      const clean = v => String(v || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 20);
      // 経路の名前をそろえる。?from=yt-old-qr などは youtube、LINE-welcome などは line、kindle-intro は book、note-jobmap は note（2026-12-11）、mail-sales・mail-waitlist は mail（2026-12-12）
      const norm = v => KNOWN[v] || (/^(yt|youtube)[_-]/.test(v) ? "youtube" : /^line[_-]/.test(v) ? "line" : /^(kindle|book|pdf)[_-]/.test(v) ? "book" : /^note[_-]/.test(v) ? "note" : /^x[_-]/.test(v) ? "x" : /^e?mail[_-]/.test(v) ? "mail" : "");
      const us = clean(q.get("utm_source")), fr = clean(q.get("from"));
      const af = (q.get("aff") || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20);
      let src = norm(us) || us || norm(fr) || (af ? "partner" : "") || (q.get("code") ? "book" : "");
      // どの記事・動画・入口から来たか（utm_campaign と utm_content。無ければ ?from= のくわしい名前）。2026-12-11
      const camp = v => String(v || "").toLowerCase().replace(/[^a-z0-9_.-]/g, "").slice(0, 60);
      let c = camp(q.get("utm_campaign"));
      if (c && q.get("utm_content")) c = (c + ":" + camp(q.get("utm_content"))).slice(0, 80);
      if (!c && fr && fr !== src && !KNOWN[fr]) c = fr;
      if (af) c = "aff-" + af;   // 紹介パートナーごとの来た人（supabase/affiliate.sql の affiliate_me が数える）
      if (!c && q.get("code")) c = "code-" + camp(q.get("code"));
      if (!src) {
        let host = "", path = "";
        try { const u = new URL(document.referrer); host = u.hostname.replace(/^www\.|^m\./, ""); path = u.pathname; } catch(e) {}
        const own = host === location.hostname && (location.pathname.split("/")[1] !== "sdb-course" || path.split("/")[1] === "sdb-course");
        src = !host || own ? (/\bLine\//.test(navigator.userAgent) ? "line" : "direct")
          : /(^|\.)(t\.co|x\.com|twitter\.com)$/.test(host) ? "x"
          : /(^|\.)(youtube\.com|youtu\.be)$/.test(host) ? "youtube"
          : /(^|\.)note\.(com|mu)$/.test(host) ? "note"
          : /(^|\.)line\.(me|naver\.jp)$/.test(host) ? "line"
          : /(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com)$/.test(host) ? "ai"
          : /(^|\.)google\./.test(host) ? "google"
          : /(^|\.)yahoo\./.test(host) ? "yahoo"
          : /(^|\.)bing\.com$/.test(host) ? "bing"
          : /(^|\.)(facebook\.com|instagram\.com|linkedin\.com|lnkd\.in)$/.test(host) ? host.split(".").slice(-2)[0].replace("lnkd", "linkedin")
          : (host === location.hostname || host === "spacify-jp.github.io") && path.split("/")[1] === "eisei-kouza" ? "eisei"
          : "other";
      }
      // 最初に開いたページ。独自ドメイン（2026-12-12〜）では頭に sdb-course が無いので、あれば外してから2段まで（2026-12-13）
      const segs = location.pathname.split("/").filter(Boolean); if (segs[0] === "sdb-course") segs.shift();
      const land = segs.slice(0, 2).join("/").slice(0, 40) || "top";
      store.set("sdb-src-v1", c ? {s: src, l: land, c, at: Date.now(), p: 1} : {s: src, l: land, at: Date.now(), p: 1});
      visitWhenHuman();
    }
  } catch(e) {}
})();
