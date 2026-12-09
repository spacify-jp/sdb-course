// 運営の数字（admin/、data-page="ops-dash"）。2026-12-09
// ・見られるのは運営の人（advisor_staff）だけ。数は Supabase の ops_dashboard()（supabase/metrics.sql）が返す
// ・登録者・会員・購入・学習は、表からその場で数える。売上（Stripe）・アクセス（Cloudflare）・LINE・X は、
//   非公開のリポジトリの ops/metrics/daily.py が毎朝 ops_metrics_daily に入れた前日の数
// ・名前もメールアドレスも出さない。数だけ
(function(){
  if (document.body.dataset.page !== "ops-dash") return;
  const ROOT = document.body.dataset.root || "./";
  const A = window.S2D && window.S2D.auth;
  const box = document.getElementById("dash");
  const esc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const num = n => n == null ? "—" : Number(n).toLocaleString("ja-JP");
  const yen = n => n == null ? "—" : Number(n).toLocaleString("ja-JP") + "円";
  const md = s => { const [, m, d] = s.split("-"); return `${+m}/${+d}`; };
  const COURSE = {sdb: "検定対策", marketer: "マーケッター", analysis: "解析エンジニア", advisor: "顧問チャット", report: "業界別レポート"};
  const PLAN = {monthly: "月額", yearly: "年額", buyout: "買い切り", org: "法人の受講者", corporate: "法人"};
  let days = 30, data = null;

  // 1つの系列だけの棒・線のグラフ（SVG）。色は学習画面の紺。値は乗せず、なぞると出す
  function chart(id, title, rows, key, opt = {}){
    const pts = rows.map(r => ({x: r.day, y: key(r)}));
    const have = pts.filter(p => p.y != null);
    const total = opt.sum ? have.reduce((a, p) => a + p.y, 0) : null;
    const W = 640, H = 170, L = 40, R = 8, T = 10, B = 22;
    const max = Math.max(1, ...have.map(p => p.y));
    const nice = (() => { const p = Math.pow(10, Math.floor(Math.log10(max))); return [1, 2, 2.5, 5, 10].map(m => m * p).find(v => v >= max); })();
    const xw = (W - L - R) / Math.max(1, pts.length);
    const yv = v => T + (H - T - B) * (1 - v / nice);
    const grid = [0, 0.5, 1].map(f => `<line x1="${L}" x2="${W - R}" y1="${yv(nice * f)}" y2="${yv(nice * f)}" stroke="#e3e8ee"/><text x="${L - 6}" y="${yv(nice * f) + 4}" text-anchor="end" font-size="11" fill="#6b7785">${num(Math.round(nice * f * 10) / 10)}</text>`).join("");
    const step = Math.ceil(pts.length / 6);
    const xl = pts.map((p, i) => i % step === 0 ? `<text x="${L + xw * i + xw / 2}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#6b7785">${md(p.x)}</text>` : "").join("");
    let marks;
    if (opt.line) {
      const seg = []; let cur = [];
      pts.forEach((p, i) => { if (p.y == null) { if (cur.length) seg.push(cur); cur = []; } else cur.push(`${L + xw * i + xw / 2},${yv(p.y)}`); });
      if (cur.length) seg.push(cur);
      marks = seg.map(s => s.length > 1 ? `<polyline points="${s.join(" ")}" fill="none" stroke="#12314f" stroke-width="2" stroke-linejoin="round"/>` : `<circle cx="${s[0].split(",")[0]}" cy="${s[0].split(",")[1]}" r="4" fill="#12314f"/>`).join("");
    } else {
      const bw = Math.max(2, Math.min(18, xw - 2));
      marks = pts.map((p, i) => p.y ? `<rect x="${L + xw * i + (xw - bw) / 2}" y="${yv(p.y)}" width="${bw}" height="${Math.max(1, yv(0) - yv(p.y))}" rx="2" fill="#1f5f99"/>` : "").join("");
    }
    const hits = pts.map((p, i) => `<rect class="hit" data-i="${i}" x="${L + xw * i}" y="${T}" width="${xw}" height="${H - T - B}" fill="transparent"/>`).join("");
    const head = opt.sum ? `<span class="dc-v">${opt.yen ? yen(total) : num(total)}<small>（${days}日の合計）</small></span>` : have.length ? `<span class="dc-v">${opt.yen ? yen(have[have.length - 1].y) : num(have[have.length - 1].y)}<small>（最新）</small></span>` : "";
    return `<figure class="dc" id="${id}"><figcaption><b>${esc(title)}</b>${head}</figcaption>
      ${have.length ? `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${grid}<line x1="${L}" x2="${W - R}" y1="${yv(0)}" y2="${yv(0)}" stroke="#b9c3cf"/>${marks}${xl}${hits}</svg><div class="dc-tip" hidden></div>`
        : `<p class="dc-none">${esc(opt.empty || "まだ数がありません")}</p>`}
      ${opt.note ? `<p class="dc-note">${esc(opt.note)}</p>` : ""}</figure>`;
  }
  function bindTips(rows, defs){
    defs.forEach(([id, key, isYen]) => {
      const fig = document.getElementById(id); if (!fig) return;
      const tip = fig.querySelector(".dc-tip"); if (!tip) return;
      fig.querySelectorAll(".hit").forEach(h => {
        const show = () => {
          const r = rows[+h.dataset.i], v = key(r);
          tip.innerHTML = `${md(r.day)}　<b>${v == null ? "—" : isYen ? yen(v) : num(v)}</b>`;
          tip.hidden = false;
          const fr = fig.getBoundingClientRect(), hr = h.getBoundingClientRect();
          tip.style.left = Math.min(fr.width - 120, Math.max(0, hr.left - fr.left + hr.width / 2 - 50)) + "px";
          fig.querySelectorAll(".hit").forEach(x => x.setAttribute("fill", "transparent"));
          h.setAttribute("fill", "rgba(18,49,79,.06)");
        };
        h.addEventListener("mouseenter", show); h.addEventListener("touchstart", show, {passive: true});
      });
      fig.addEventListener("mouseleave", () => { tip.hidden = true; fig.querySelectorAll(".hit").forEach(x => x.setAttribute("fill", "transparent")); });
    });
  }
  const tile = (label, value, sub) => `<div class="dt"><span class="dt-l">${esc(label)}</span><b class="dt-v">${value}</b>${sub ? `<span class="dt-s">${sub}</span>` : ""}</div>`;
  const sumLast = (rows, n, f) => { const v = rows.slice(-n).map(f).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
  const lastVal = (rows, f) => { for (let i = rows.length - 1; i >= 0; i--) { const v = f(rows[i]); if (v != null) return v; } return null; };

  function paint(){
    const now = data.now, all = data.days, rows = all.slice(-days);
    const ext = r => r.ext || {};
    const rev = r => ext(r).stripe ? ext(r).stripe.revenue : null;
    const visits = r => ext(r).web ? ext(r).web.visits : null;
    const views = r => ext(r).web ? ext(r).web.views : null;
    const paid = r => r.db ? r.db.paid : null;
    const line = r => ext(r).line ? ext(r).line.followers : null;
    const xf = r => ext(r).x_followers != null ? ext(r).x_followers : null;
    const mrr = lastVal(all, r => ext(r).stripe ? ext(r).stripe.mrr : null);
    const hasExt = all.some(r => r.ext);
    const lastExt = [...all].reverse().find(r => r.ext);
    const mem = Object.entries(now.members || {}).sort((a, b) => b[1] - a[1]);
    const free = Math.max(0, (now.users || 0) - (now.paid || 0));

    const tiles = [
      tile("登録した人（無料を含む）", num(now.users), `この7日 +${num(now.users_7d)}・30日 +${num(now.users_30d)}`),
      tile("有料の会員", num(now.paid), `無料のまま ${num(free)}人${now.trialing ? `・お試し中 ${num(now.trialing)}` : ""}`),
      tile("月の定期の売上（MRR）", mrr == null ? "—" : yen(mrr), "Stripe の契約から。年額は12で割る"),
      tile("この30日の売上", hasExt ? yen(sumLast(all, 30, rev)) : "—", "Stripe の入金。返金を引く前"),
      tile("この7日の訪問", hasExt ? num(sumLast(all, 7, visits)) : "—", hasExt ? `ページの表示 ${num(sumLast(all, 7, views))}` : "Cloudflare"),
      tile("この7日に学んだ人", num(now.learners_7d), `ログインした人。解き終わり ${num(now.finishes_7d)}回（ログインなしも）`),
      tile("LINE の友だち", num(lastVal(all, line)), ""),
      tile("X のフォロワー", num(lastVal(all, xf)), "")
    ].join("");

    const defs = [
      ["c-users", r => r.users, false], ["c-paid", paid, false], ["c-sign", r => r.signups, false],
      ["c-rev", rev, true], ["c-visit", visits, false], ["c-fin", r => r.finishes, false], ["c-learn", r => r.learners, false]
    ];
    const charts = [
      chart("c-users", "登録した人（累計）", rows, r => r.users, {line: true}),
      chart("c-paid", "有料の会員（その日の数）", rows, paid, {line: true, empty: "この画面を開いた日と、毎朝の集計の日に記録します", note: "この画面を開いた日・毎朝の集計の日の数。記録の無い日は線が途切れます"}),
      chart("c-sign", "新しく登録した人（毎日）", rows, r => r.signups, {sum: true}),
      chart("c-rev", "売上（毎日、Stripe）", rows, rev, {sum: true, yen: true, empty: "毎朝の集計（非公開のリポジトリの guards）から入ります。まだありません"}),
      chart("c-visit", "訪問（毎日、Cloudflare）", rows, visits, {sum: true, empty: "毎朝の集計から入ります。Cloudflare の読み取り用の鍵（CF_API_TOKEN）が要ります"}),
      chart("c-fin", "問題を解き終わった回数（毎日。10問力試し・章末テスト・模擬試験）", rows, r => r.finishes, {sum: true}),
      chart("c-learn", "学んだ人（毎日、ログインした人）", rows, r => r.learners, {sum: false})
    ].join("");

    const memRows = mem.map(([k, n]) => { const [c, p] = k.split(":"); return `<tr><td>${esc(COURSE[c] || c)}</td><td>${esc(PLAN[p] || p)}</td><td class="n">${num(n)}</td></tr>`; }).join("") || `<tr><td colspan="3">まだいません</td></tr>`;
    const wl = Object.entries(now.waitlist || {}).map(([k, n]) => `<tr><td>${esc(k)}</td><td class="n">${num(n)}</td></tr>`).join("") || `<tr><td colspan="2">まだいません</td></tr>`;
    const web = lastExt && lastExt.ext.web;
    const pages = web ? web.pages.map(([p, n]) => `<tr><td>${esc(p)}</td><td class="n">${num(n)}</td></tr>`).join("") : "";
    const refs = web ? web.refs.map(([p, n]) => `<tr><td>${esc(p || "（直接・不明）")}</td><td class="n">${num(n)}</td></tr>`).join("") : "";
    const st = lastExt && lastExt.ext.stripe;
    const byPrice = st ? Object.entries(st.subs_by_price || {}).map(([k, n]) => `<tr><td>${esc(k)}</td><td class="n">${num(n)}</td></tr>`).join("") : "";

    const table = `<details class="dash-raw"><summary>毎日の数を表で見る</summary><div class="dash-scroll"><table class="dash-t"><thead><tr><th>日</th><th>登録（累計）</th><th>新規登録</th><th>有料会員</th><th>売上</th><th>訪問</th><th>解き終わり</th><th>学んだ人</th><th>LINE</th><th>X</th></tr></thead><tbody>
      ${[...rows].reverse().map(r => `<tr><td>${md(r.day)}</td><td class="n">${num(r.users)}</td><td class="n">${num(r.signups)}</td><td class="n">${num(paid(r))}</td><td class="n">${rev(r) == null ? "—" : yen(rev(r))}</td><td class="n">${num(visits(r))}</td><td class="n">${num(r.finishes)}</td><td class="n">${num(r.learners)}</td><td class="n">${num(line(r))}</td><td class="n">${num(xf(r))}</td></tr>`).join("")}
      </tbody></table></div></details>`;

    box.innerHTML = `
      <div class="dash-bar"><span>期間</span>${[30, 90].map(n => `<button type="button" data-days="${n}" aria-pressed="${n === days}">${n}日</button>`).join("")}
        <span class="dash-at">${new Date(data.at).toLocaleString("ja-JP")} 時点${lastExt ? `・売上とアクセスは ${md(lastExt.day)} の分まで` : ""}</span></div>
      <div class="dash-tiles">${tiles}</div>
      <div class="dash-charts">${charts}</div>
      <div class="dash-cols">
        <section class="panel"><h2>会員の内訳（今）</h2><table class="dash-t"><thead><tr><th>講座</th><th>プラン</th><th class="n">人数</th></tr></thead><tbody>${memRows}</tbody></table>
          ${now.past_due ? `<p class="dc-note">支払いの遅れ ${num(now.past_due)}件</p>` : ""}<p class="dc-note">この30日に解約になった契約 ${num(now.canceled_30d)}件</p></section>
        <section class="panel"><h2>買い切り・申し込み（累計）</h2><table class="dash-t"><tbody>
          <tr><td>PDF版</td><td class="n">${num(now.pdf)}件・${yen(now.pdf_yen)}</td></tr>
          <tr><td>独自資格の受験</td><td class="n">${num(now.exam_paid)}件・${yen(now.exam_yen)}</td></tr>
          <tr><td>業界別レポート（1業界）</td><td class="n">${num(now.reports)}件</td></tr>
          <tr><td>友だちの紹介</td><td class="n">${num(now.referrals)}件</td></tr>
          <tr><td>満足度（30日）</td><td class="n">${now.survey_30d && now.survey_30d.n ? `${now.survey_30d.avg}（${num(now.survey_30d.n)}件）` : "—"}</td></tr></tbody></table></section>
        <section class="panel"><h2>予約・待機リスト</h2><table class="dash-t"><tbody>${wl}</tbody></table></section>
        ${byPrice ? `<section class="panel"><h2>Stripe の契約（価格ごと）</h2><table class="dash-t"><tbody>${byPrice}</tbody></table></section>` : ""}
        ${pages ? `<section class="panel"><h2>よく見られたページ（${md(lastExt.day)}）</h2><table class="dash-t"><tbody>${pages}</tbody></table></section>` : ""}
        ${refs ? `<section class="panel"><h2>どこから来たか（${md(lastExt.day)}）</h2><table class="dash-t"><tbody>${refs}</tbody></table></section>` : ""}
      </div>
      ${table}
      <p class="dc-note">登録した人・会員・購入・学習は、開いたときに表から数えています。売上・訪問・LINE・X は、毎朝7時半の集計が前日の分を入れます。</p>`;
    box.querySelectorAll("[data-days]").forEach(b => b.addEventListener("click", () => { days = +b.dataset.days; paint(); }));
    bindTips(rows, defs);
  }

  async function render(){
    if (!A || !A.user) { box.innerHTML = `<section class="panel"><p style="margin:0 0 12px">運営の数字の画面です。ログインしてください。</p><a class="btn gold" href="${ROOT}login/?next=${encodeURIComponent("admin/")}">ログインする</a></section>`; return; }
    box.innerHTML = `<section class="panel"><p>数えています…</p></section>`;
    try {
      const {data: d, error} = await (await A.client()).rpc("ops_dashboard", {p_days: 90});
      if (error) throw error;
      data = d; paint();
    } catch(e) {
      const m = String(e && e.message || e);
      box.innerHTML = `<section class="panel"><p style="margin:0">${/not_staff/.test(m) ? `この画面は運営の人だけが見られます（ログイン中：${esc(A.user.email)}）。` : /ops_dashboard|function/.test(m) ? "数を返す仕組みがまだ Supabase にありません（supabase/metrics.sql を SQL Editor で実行してください）。" : "読み込めませんでした：" + esc(m)}</p></section>`;
    }
  }
  let who;
  (A ? A.ready : Promise.resolve()).then(() => { who = A && A.user ? A.user.id : null; return render(); });
  if (A) A.onChange(u => { const id = u ? u.id : null; if (who !== undefined && id !== who) { who = id; render(); } });
})();
