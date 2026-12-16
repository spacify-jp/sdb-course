// ログインと、学習記録の同期（Supabase）。
// ・学習画面は今までどおり S2D.store（このブラウザの中）を読み書きする。ここはその裏で、
//   ログインしている人の記録を Supabase の progress 表と突き合わせるだけ。
// ・ログインしていない人には何もしない（Supabase のプログラムも読み込まない）。
// ・同じ記録を2つの端末で直したときは、あとから直したほうを残す。
(function(){
  const CFG = {
    url: "https://zwzmcagvyjtxgtvegcxn.supabase.co",
    key: "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8",   // 公開してよい鍵（読み書きの範囲は表の側で本人に限っている）
    lib: "assets/vendor/supabase-2.119.1.js"
  };
  const SESSION_KEY = "sb-zwzmcagvyjtxgtvegcxn-auth-token";
  const META = "s2d-sync";          // 同期の控え（"sdb-" で始めないので、書き出しや同期の対象にならない）
  const DB = window.S2D.store;
  const ROOT = document.body.dataset.root || "./";
  const IS_LOGIN = document.body.dataset.page === "login";

  let sb = null, user = null, applying = false, timer = null, lastPull = 0;
  const listeners = [];
  const auth = {
    user: null, member: false, ready: null, status: "",
    courses: [],   // 会員になっている講座（sdb / marketer / analysis）。member は sdb の会員かどうか
    isMemberOf(c){ return auth.courses.includes(c); },
    // 会員だけが読める原稿を受け取る（会員でなければ、表の側で断られる）
    async loadPaid(name){
      const {data, error} = await (await getClient()).from("course_files").select("body").eq("name", name).maybeSingle();
      if (error || !data) { const e = new Error("locked"); e.locked = true; throw e; }
      return data.body;
    },
    refreshMember,
    onChange(fn){ listeners.push(fn); },
    client: () => getClient(),
    signOut, push
  };
  window.S2D.auth = auth;

  function hasSession(){ try { return !!localStorage.getItem(SESSION_KEY); } catch(e) { return false; } }
  function meta(){ return DB.get(META, {}) || {}; }
  function saveMeta(m){ applying = true; try { DB.set(META, m); } finally { applying = false; } }
  async function refreshMember(){
    let cs = [];
    if (user) {
      try {
        const r = await sb.rpc("member_courses");
        if (!r.error && Array.isArray(r.data)) cs = r.data;
        else { const {data, error} = await sb.rpc("is_member"); if (!error && data) cs = ["sdb"]; }   // courses.sql をまだ実行していないとき
      } catch(e) {}
    }
    const m = cs.includes("sdb");
    const changed = m !== auth.member || cs.join() !== auth.courses.join();
    auth.courses = cs; auth.member = m;
    if (changed) emit();
    return m;
  }
  function emit(){ auth.user = user; listeners.forEach(fn => { try { fn(user); } catch(e) {} }); paint(); }

  function loadLib(){
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    return new Promise((ok, ng) => { const s = document.createElement("script"); s.src = ROOT + CFG.lib; s.onload = ok; s.onerror = () => ng(new Error("読み込めませんでした")); document.head.appendChild(s); });
  }
  async function getClient(){
    if (sb) return sb;
    await loadLib();
    sb = window.supabase.createClient(CFG.url, CFG.key, {auth: {flowType: "implicit", detectSessionInUrl: IS_LOGIN, persistSession: true, autoRefreshToken: true}});
    return sb;
  }

  // ---- 取り込み：サーバの記録をこのブラウザに反映する
  async function pull(first){
    const m = meta();
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const {data, error} = await sb.from("progress").select("key,value,updated_at").order("key").range(from, from + 999);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 1000) break;
    }
    const server = new Set();
    let changed = false;
    applying = true;
    try {
      if (first) {   // この端末で初めてこの会員として同期する：上書きする前に、今の記録を控えておく
        const local = DB.exportAll();
        if (Object.keys(local.data).length && rows.length) { try { localStorage.setItem("s2d-backup", JSON.stringify(local)); } catch(e) {} }
      }
      rows.forEach(r => {
        server.add(r.key);
        const mine = m.dirty && m.dirty[r.key];
        if (mine && mine > Date.parse(r.updated_at)) return;        // こちらのほうが新しい → あとで送る
        const cur = DB.get(r.key, null);
        if (JSON.stringify(cur) !== JSON.stringify(r.value)) {
          if (r.value == null) DB.remove(r.key); else DB.set(r.key, r.value);
          changed = true;
        }
        if (mine) delete m.dirty[r.key];
      });
    } finally { applying = false; }
    if (first) {     // サーバに無い、この端末の記録は送る
      m.dirty = m.dirty || {};
      DB.keys("sdb-").forEach(k => { if (!server.has(k) && !m.dirty[k]) m.dirty[k] = Date.now(); });
    }
    saveMeta(m);
    lastPull = Date.now();
    return changed;
  }

  // ---- 送り出し：この端末で変わった記録をサーバに書く
  async function push(){
    clearTimeout(timer); timer = null;
    if (!sb || !user) return;
    const m = meta(), dirty = m.dirty || {}, keys = Object.keys(dirty);
    if (!keys.length) return;
    const rows = keys.map(k => ({user_id: user.id, key: k, value: DB.get(k, null), updated_at: new Date(dirty[k]).toISOString()}));
    for (let i = 0; i < rows.length; i += 200) {
      const {error} = await sb.from("progress").upsert(rows.slice(i, i + 200), {onConflict: "user_id,key"});
      if (error) { auth.status = "error"; paint(); return; }
    }
    const now = meta();   // 送っている間にさらに変わったものは残す
    keys.forEach(k => { if (now.dirty && now.dirty[k] === dirty[k]) delete now.dirty[k]; });
    saveMeta(now);
    auth.status = "ok"; paint();
  }

  DB.onChange(k => {
    if (applying || !user || !k || !k.startsWith("sdb-")) return;
    const m = meta(); m.dirty = m.dirty || {}; m.dirty[k] = Date.now(); saveMeta(m);
    clearTimeout(timer); timer = setTimeout(() => push().catch(() => {}), 1500);
  });
  document.addEventListener("visibilitychange", () => {
    if (!user) return;
    if (document.visibilityState === "hidden") push().catch(() => {});
    else if (Date.now() - lastPull > 60000) pull(false).then(ch => { if (ch) location.reload(); }).catch(() => {});
  });

  async function start(){
    if (!IS_LOGIN && !hasSession()) { emit(); return null; }
    try {
      await getClient();
      const {data} = await sb.auth.getSession();
      user = data.session ? data.session.user : null;
      sb.auth.onAuthStateChange((ev, s) => { const u = s ? s.user : null; if ((u && u.id) !== (user && user.id)) { user = u; if (!u) { auth.member = false; auth.courses = []; } emit(); } });
      if (!user) { emit(); return null; }
      const m = meta(), first = m.uid !== user.id;
      if (first) saveMeta({uid: user.id, dirty: {}});
      emit();
      await refreshMember();
      const changed = await pull(first);
      await push();
      if (changed && !IS_LOGIN) {   // 別の端末の記録を取り込んだ：画面を読み直して反映（1回だけ）
        let again = false; try { again = sessionStorage.getItem("s2d-reloaded") === "1"; sessionStorage.setItem("s2d-reloaded", "1"); } catch(e) {}
        if (!again) { location.reload(); return user; }
      }
      try { sessionStorage.removeItem("s2d-reloaded"); } catch(e) {}
      auth.status = "ok"; paint();
    } catch(e) { auth.status = "error"; paint(); }
    return user;
  }

  async function signOut(){
    try { await push(); } catch(e) {}
    try { await (await getClient()).auth.signOut(); } catch(e) {}
    try { localStorage.removeItem(SESSION_KEY); } catch(e) {}
    // 共用の端末でも残らないように、このブラウザの学習記録を消す（記録はサーバに残っている）
    applying = true; try { DB.clear("sdb-"); DB.remove(META); } finally { applying = false; }
    user = null; auth.member = false; auth.courses = []; emit();
  }

  // サイトのいちばん上から見た、今のページの場所（ログインのあとに戻る先）
  function here(){
    const base = new URL(ROOT, location.href).pathname;
    return (location.pathname.startsWith(base) ? location.pathname.slice(base.length) : "") + location.search + location.hash;
  }

  // ---- 画面の表示：[data-acct] のリンクと、サイドの注記
  function paint(){
    document.body.classList.toggle("is-member", !!auth.member);
    document.body.classList.toggle("is-user", !!user);
    document.querySelectorAll("[data-acct]").forEach(a => {
      const t = a.querySelector("span") || a;
      if (user) { t.textContent = auth.member ? "会員" : "ログイン中"; a.href = ROOT + (auth.member ? "my/plan/" : "my/settings/#account"); a.title = user.email || ""; a.classList.toggle("is-member", auth.member); }
      else { t.textContent = "ログイン"; a.href = ROOT + "login/?next=" + encodeURIComponent(here()); a.removeAttribute("title"); a.classList.remove("is-member"); }
    });
    const note = document.querySelector(".side-note");
    if (note) note.textContent = user ? (auth.status === "error" ? "記録をサーバに保存できませんでした。通信を確かめてください。" : "ログイン中。学習の記録は、ほかの端末と同じになります。") : "学習の記録は、このブラウザの中に保存されます。ログインすると、ほかの端末でも続きから学べます。";
  }

  auth.ready = start();
})();
