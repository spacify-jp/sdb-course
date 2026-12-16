// 運営の数字（admin/、data-page="ops-dash"）。2026-12-09
// ・見られるのは運営の人（advisor_staff）だけ。数は Supabase の ops_dashboard()（supabase/metrics.sql）が返す
// ・登録者・会員・購入・学習は、表からその場で数える。売上（Stripe）・LINE・X は、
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
  const COURSE = {sdb: "検定対策", marketer: "ビジネス活用", analysis: "解析エンジニア", advisor: "顧問チャット", report: "業界別レポート"};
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
    // 数え始め（supabase/metrics.sql の ops_count_from。2026-12-13 20:50）の日までの売上・契約は、佐藤さん本人の試しなので出さない
    const ext = r => { const e = r.ext || {}; if (r.day > "2026-12-13") return e; const {stripe, web, ...rest} = e; return rest; };
    const rev = r => ext(r).stripe ? ext(r).stripe.revenue : null;
    // Cloudflare の訪問・表示は機械を含むので出さない（2026-12-13 佐藤さん「機械のアクセスはカウントするな」）。来た人は first_visits の人だけの数（ops_channels）
    const human7 = ch ? Object.values(ch.d7 || {}).reduce((a, x) => a + ((x || {}).visits || 0), 0) : null;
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
      tile("この7日に来た人", num(human7), "画面を操作した人だけ（機械は数えない）。12/13 20:50 から"),
      tile("この7日に学んだ人", num(now.learners_7d), `ログインした人。解き終わり ${num(now.finishes_7d)}回（ログインなしも）`),
      tile("LINE の友だち", num(lastVal(all, line)), ""),
      tile("X のフォロワー", num(lastVal(all, xf)), "")
    ].join("");

    const defs = [
      ["c-users", r => r.users, false], ["c-paid", paid, false], ["c-sign", r => r.signups, false],
      ["c-rev", rev, true], ["c-fin", r => r.finishes, false], ["c-learn", r => r.learners, false]
    ];
    const charts = [
      chart("c-users", "登録した人（累計）", rows, r => r.users, {line: true}),
      chart("c-paid", "有料の会員（その日の数）", rows, paid, {line: true, empty: "この画面を開いた日と、毎朝の集計の日に記録します", note: "この画面を開いた日・毎朝の集計の日の数。記録の無い日は線が途切れます"}),
      chart("c-sign", "新しく登録した人（毎日）", rows, r => r.signups, {sum: true}),
      chart("c-rev", "売上（毎日、Stripe）", rows, rev, {sum: true, yen: true, empty: "毎朝の集計（非公開のリポジトリの guards）から入ります。まだありません"}),
      chart("c-fin", "問題を解き終わった回数（毎日。10問力試し・章末テスト・模擬試験）", rows, r => r.finishes, {sum: true}),
      chart("c-learn", "学んだ人（毎日、ログインした人）", rows, r => r.learners, {sum: false})
    ].join("");

    const memRows = mem.map(([k, n]) => { const [c, p] = k.split(":"); return `<tr><td>${esc(COURSE[c] || c)}</td><td>${esc(PLAN[p] || p)}</td><td class="n">${num(n)}</td></tr>`; }).join("") || `<tr><td colspan="3">まだいません</td></tr>`;
    const wl = Object.entries(now.waitlist || {}).map(([k, n]) => `<tr><td>${esc(k)}</td><td class="n">${num(n)}</td></tr>`).join("") || `<tr><td colspan="2">まだいません</td></tr>`;
    const st = lastExt && ext(lastExt).stripe;
    const byPrice = st ? Object.entries(st.subs_by_price || {}).map(([k, n]) => `<tr><td>${esc(k)}</td><td class="n">${num(n)}</td></tr>`).join("") : "";

    const table = `<details class="dash-raw"><summary>毎日の数を表で見る</summary><div class="dash-scroll"><table class="dash-t"><thead><tr><th>日</th><th>登録（累計）</th><th>新規登録</th><th>有料会員</th><th>売上</th><th>解き終わり</th><th>学んだ人</th><th>LINE</th><th>X</th></tr></thead><tbody>
      ${[...rows].reverse().map(r => `<tr><td>${md(r.day)}</td><td class="n">${num(r.users)}</td><td class="n">${num(r.signups)}</td><td class="n">${num(paid(r))}</td><td class="n">${rev(r) == null ? "—" : yen(rev(r))}</td><td class="n">${num(r.finishes)}</td><td class="n">${num(r.learners)}</td><td class="n">${num(line(r))}</td><td class="n">${num(xf(r))}</td></tr>`).join("")}
      </tbody></table></div></details>`;

    box.innerHTML = `
      <div class="dash-bar"><span>期間</span>${[30, 90].map(n => `<button type="button" data-days="${n}" aria-pressed="${n === days}">${n}日</button>`).join("")}
        <span class="dash-at">${new Date(data.at).toLocaleString("ja-JP")} 時点${lastExt ? `・売上は ${md(lastExt.day)} の分まで` : ""}</span></div>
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
      </div>
      ${channelsHtml()}
      ${gapsHtml()}
      ${table}
      <p class="dc-note">登録した人・会員・購入・学習は、開いたときに表から数えています。売上・LINE・X は、毎朝7時半の集計が前日の分を入れます。来た人は、画面を操作した人だけを数えています（検索エンジンなどの機械は数えません）。どの数も 12/13 20:50 から数えています（それより前の登録・契約は運営の試しなので数えません）。</p>`;
    box.querySelectorAll("[data-days]").forEach(b => b.addEventListener("click", () => { days = +b.dataset.days; paint(); }));
    bindTips(rows, defs);
    bindManual();
    bindGaps();
  }

  // ---- AI に聞かれた、サイトに載っていないこと（2026-12-14。supabase/ai.sql の ai_gaps） ----
  let gaps = null, gapsErr = "";
  async function loadGaps(){
    try {
      const {data: d, error} = await (await A.client()).rpc("ai_gaps_list", {p_limit: 300});
      if (error) throw error;
      gaps = d || []; gapsErr = "";
    } catch(e) {
      gaps = null;
      gapsErr = /ai_gaps_list|function/.test(String(e && e.message || e)) ? "メモの仕組みがまだ Supabase にありません（supabase/ai.sql を SQL Editor でもう一度実行してください）。" : "読み込めませんでした。";
    }
  }
  function gapsHtml(){
    const head = `<section class="panel dash-wide" id="ai-gaps"><h2>サットAIに聞かれた、サイトに載っていないこと</h2>`;
    if (!gaps) return head + `<p class="dc-note">${esc(gapsErr)}</p></section>`;
    const open = gaps.filter(g => !g.done).length;
    const rows = gaps.map(g => `<tr${g.done ? ' style="opacity:.55"' : ""}><td>${md(g.created_at.slice(0, 10))}</td><td>${esc(g.question)}</td><td>${esc(g.missing)}</td>
      <td><label style="white-space:nowrap"><input type="checkbox" data-gap="${g.id}"${g.done ? " checked" : ""}> 対応した</label></td></tr>`).join("");
    return head + (rows ? `<div class="dash-scroll"><table class="dash-t"><thead><tr><th>日</th><th>質問</th><th>サイトに無かったこと</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="dc-note">まだありません。</p>`) +
      `<p class="dc-note">「サットAI」で、答えに要ることがサイトの資料に無かった質問です（まだ対応していないもの ${num(open)}件）。新しい章・記事・よくある質問のネタにしてください。だれの質問かは記録していません。</p></section>`;
  }
  function bindGaps(){
    box.querySelectorAll("[data-gap]").forEach(cb => cb.addEventListener("change", async () => {
      cb.disabled = true;
      const {error} = await (await A.client()).rpc("ai_gap_done", {p_id: +cb.dataset.gap, p_done: cb.checked});
      if (error) { cb.checked = !cb.checked; } else { const g = gaps.find(x => x.id === +cb.dataset.gap); if (g) g.done = cb.checked; }
      cb.disabled = false;
    }));
  }

  // ---- 発信ごとの数字（2026-12-10。supabase/channels.sql の ops_channels） ----
  const SRC = {x: "X", youtube: "YouTube", note: "note", line: "LINE", google: "Google の検索", yahoo: "Yahoo! の検索", bing: "Bing の検索",
    ai: "AI（ChatGPT など）", eisei: "旧サイト", book: "本（Kindle・紙・PDF）", mail: "メール", udemy: "Udemy", facebook: "Facebook",
    linkedin: "LinkedIn", instagram: "Instagram", direct: "直接（ブックマーク・アプリの中など）", other: "その他のサイト", unknown: "不明（経路を覚える前の人）"};
  const MANUAL = [
    ["kdp_units", "Kindle・紙の本の冊数（KDP）", "冊"], ["kdp_yen", "KDP のロイヤリティ", "円"], ["kenp_pages", "Kindle Unlimited の既読ページ", "ページ"],
    ["note_paid_n", "note の有料記事が売れた件数", "件"], ["note_paid_yen", "note の有料記事の売上", "円"], ["note_pv", "note の閲覧数（週）", "回"],
    ["yt_ctr", "YouTube のクリック率（Studio、週）", "%"], ["consult_offline", "サイトの外から来た法人の相談（メールなど）", "件"]
  ];
  let ch = null, chErr = "";
  const mondayOf = d => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
  function channelsHtml(){
    if (!ch) return chErr ? `<section class="panel"><h2>発信ごとの数字</h2><p class="dc-note">${esc(chErr)}</p></section>` : "";
    const keys = [...new Set([...Object.keys(ch.d28 || {}), ...Object.keys(ch.members_by_src || {})])];
    const v = (w, s, k) => ((ch[w] || {})[s] || {})[k] || 0;
    keys.sort((a, b) => (v("d28", b, "visits") + v("d28", b, "signups") * 10) - (v("d28", a, "visits") + v("d28", a, "signups") * 10));
    const cell = (s, k) => `<td class="n">${num(v("d7", s, k))}<small> / ${num(v("d28", s, k))}</small></td>`;
    const rows = keys.map(s => `<tr><td>${esc(SRC[s] || s)}</td>${cell(s, "visits")}${cell(s, "quiz")}${cell(s, "signups")}${cell(s, "members")}<td class="n">${num((ch.members_by_src || {})[s] || 0)}</td></tr>`).join("")
      || `<tr><td colspan="6">まだありません（supabase/channels.sql を実行した日から数えます）</td></tr>`;
    const last = lastExtRow(), e = last ? last.ext : {};
    const x7 = e.x7 || {}, yt = (e.youtube || {}).ja || {}, nt = e.note || {};
    const chan = `<table class="dash-t"><thead><tr><th>発信</th><th>出した数</th><th>見られた数</th><th>サイトへ</th><th>ファン</th></tr></thead><tbody>
      <tr><td>X（7日）</td><td class="n">${num(x7.posts)}本</td><td class="n">表示 ${num(x7.impressions)}</td><td class="n">URL ${num(x7.link_clicks)}・プロフ ${num(x7.profile_clicks)}</td><td class="n">${num(e.x_followers)}</td></tr>
      <tr><td>YouTube 日本語（28日）</td><td class="n">${num(yt.videos)}本</td><td class="n">再生 ${num(yt.views_28d)}・検索 ${num(yt.search_28d)}</td><td class="n">外部 ${num(yt.ext_url_28d)}</td><td class="n">${num(yt.subscribers)}<small>（+${num(yt.gained_28d)}）</small></td></tr>
      <tr><td>note（累計）</td><td class="n">${num(nt.note_count)}本</td><td class="n">スキ ${num(nt.likes)}${nt.pv != null ? `・閲覧 ${num(nt.pv)}` : ""}${nt.pv_7d != null ? `<small>（7日 ${num(nt.pv_7d)}）</small>` : ""}</td><td class="n">${nt.sales_month != null ? `今月の売上 ${num(nt.sales_month)}円` : "—"}</td><td class="n">${num(nt.followers)}</td></tr>
      <tr><td>LINE</td><td class="n">火・金</td><td class="n">—</td><td class="n">—</td><td class="n">${num((e.line || {}).followers)}<small>（ブロック ${num((e.line || {}).blocks)}）</small></td></tr></tbody></table>`;
    const wk = ch.week && ch.week.data;
    const VERD = {keep: "続ける", watch: "様子を見る", swap: "入れ替え候補", fix: "行き先を直す", none: "まだ判断しない"};
    const week = wk ? `<section class="panel dash-wide"><h2>週の判定（${md(ch.week.day)}）</h2><p class="dc-note">${esc(wk.summary || "")}</p><table class="dash-t"><thead><tr><th>発信</th><th>判定</th><th>理由</th></tr></thead><tbody>
      ${(wk.channels || []).map(c => `<tr><td>${esc(SRC[c.src] || c.src)}</td><td><b>${esc(VERD[c.verdict] || c.verdict)}</b></td><td>${esc(c.why || "")}</td></tr>`).join("")}</tbody></table></section>` : "";
    const mon = mondayOf(new Date());
    const man = ch.manual || [];
    const manRows = man.slice(0, 8).map(r => `<tr><td>${md(r.day)}〜</td>${MANUAL.map(([k]) => `<td class="n">${num(r.data[k])}</td>`).join("")}</tr>`).join("");
    const form = `<section class="panel" id="manual"><h2>手で入れる数（週に1回、月曜に先週の分）</h2>
      <p class="dc-note">Kindle（KDP のレポート）は、自動で取れません。note の閲覧（週）と有料記事の売上は、12/13 から毎朝の集計が自動で入れます（取れない週だけ、ここに入れた数を使います）。週の始まりの日を選んで、分かる項目だけ入れてください。空の項目は今の値のままです。</p>
      <form id="man-f" class="man-f"><label>週の始まり（月曜）<input type="date" name="day" value="${mondayOf(new Date(Date.now() - 7 * 864e5))}" max="${mon}"></label>
      ${MANUAL.map(([k, l, u]) => `<label>${esc(l)}<span><input type="number" step="any" min="0" name="${k}" inputmode="decimal"> ${u}</span></label>`).join("")}
      <button class="btn gold" type="submit">入れる</button> <span id="man-msg" role="status" class="dc-note"></span></form>
      ${manRows ? `<div class="dash-scroll"><table class="dash-t"><thead><tr><th>週</th>${MANUAL.map(([, l]) => `<th>${esc(l)}</th>`).join("")}</tr></thead><tbody>${manRows}</tbody></table></div>` : ""}</section>`;
    return `<h2 class="dash-h">発信ごとの数字</h2>
      <div class="dash-cols">
        <section class="panel dash-wide"><h2>どの発信から来た人が、どこまで進んだか</h2>
          <div class="dash-scroll"><table class="dash-t"><thead><tr><th>はじめて来た経路</th><th class="n">来た人</th><th class="n">力試し</th><th class="n">登録</th><th class="n">会員に</th><th class="n">今の会員</th></tr></thead><tbody>${rows}</tbody></table></div>
          <p class="dc-note">左が7日、右の小さい数が28日。「来た人」ははじめて来たブラウザの数、「力試し」は10問力試しを解き終わった回数（解き直しは数えない）。経路は、リンクの utm_source（LINE は ?from=LINE）か、どのサイトから来たかで決めます。見積りの依頼 ${num(ch.quotes.d7)}件 / ${num(ch.quotes.d28)}件、解約 ${num(ch.canceled.d7)}件 / ${num(ch.canceled.d28)}件。</p></section>
        ${campHtml()}
        <section class="panel dash-wide"><h2>発信の側の数（${last ? md(last.day) : "—"}）</h2>${chan}<p class="dc-note">毎朝の集計が、X の数字・旧サイトのリポジトリの YouTube と note の控えから入れます。</p></section>
        ${week}
      </div>${form}`;
  }
  // 記事・動画・入口ごと（2026-12-11。リンクの utm_campaign と utm_content、?from= のくわしい名前）
  function campHtml(){
    const L = ch.campaigns;
    if (!Array.isArray(L)) return `<section class="panel dash-wide"><h2>どの記事・動画から来たか</h2><p class="dc-note">数える仕組みがまだ Supabase にありません（supabase/channels.sql を SQL Editor でもう一度実行してください）。</p></section>`;
    const rows = L.map(r => `<tr><td>${esc(SRC[r.src] || r.src)}</td><td style="word-break:break-all">${esc(r.c)}</td><td class="n">${num(r.visits || 0)}</td><td class="n">${num(r.signups || 0)}</td><td class="n">${num(r.members || 0)}</td></tr>`).join("")
      || `<tr><td colspan="5">まだありません（channels.sql を実行した日から数えます）</td></tr>`;
    return `<section class="panel dash-wide"><h2>どの記事・動画から来たか（28日）</h2>
      <div class="dash-scroll"><table class="dash-t"><thead><tr><th>経路</th><th>記事・動画・入口</th><th class="n">来た人</th><th class="n">登録</th><th class="n">今の会員</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="dc-note">名前は、リンクに付けた utm_campaign（動画や記事のフォルダの名前）と utm_content（top＝冒頭・説明欄の一番上、footer＝記事の最後、qr＝動画の画面の QR など）。?from= のくわしい名前（line-welcome、yt-old-qr など）もここに出ます。はじめて来たときの1回だけを数えます。「今の会員」は、その経路で来た人のうち、いま会員の人の数です。</p></section>`;
  }
  function lastExtRow(){ return data ? [...data.days].reverse().find(r => r.ext) : null; }
  function bindManual(){
    const f = document.getElementById("man-f"); if (!f) return;
    f.addEventListener("submit", async ev => {
      ev.preventDefault();
      const fd = new FormData(f), body = {}, msg = document.getElementById("man-msg");
      MANUAL.forEach(([k]) => { const s = String(fd.get(k) || "").trim(); if (s !== "") body[k] = Number(s); });
      if (!Object.keys(body).length) { msg.textContent = "入れる数がありません"; return; }
      msg.textContent = "入れています…";
      try {
        const {error} = await (await A.client()).rpc("ops_manual_put", {p_day: fd.get("day"), p_data: body});
        if (error) throw error;
        msg.textContent = "入れました";
        await loadChannels(); paint();
      } catch(e) { msg.textContent = "入れられませんでした　" + String(e && e.message || e); }
    });
  }
  async function loadChannels(){
    try {
      const {data: d, error} = await (await A.client()).rpc("ops_channels");
      if (error) throw error;
      ch = d; chErr = "";
    } catch(e) {
      ch = null;
      chErr = /ops_channels|function/.test(String(e && e.message || e)) ? "発信ごとの数を返す仕組みがまだ Supabase にありません（supabase/channels.sql を SQL Editor で実行してください）。" : "発信ごとの数を読み込めませんでした。";
    }
  }

  async function render(){
    if (!A || !A.user) { box.innerHTML = `<section class="panel"><p style="margin:0 0 12px">運営の数字の画面です。ログインしてください。</p><a class="btn gold" href="${ROOT}login/?next=${encodeURIComponent("admin/")}">ログインする</a></section>`; return; }
    box.innerHTML = `<section class="panel"><p>数えています…</p></section>`;
    try {
      const {data: d, error} = await (await A.client()).rpc("ops_dashboard", {p_days: 90});
      if (error) throw error;
      // 運営の人のブラウザに印を付ける（この人の訪問・解答・登録・契約を数から外す。2026-12-12）
      try { if (window.S2D && S2D.store && !S2D.store.isInternal()) S2D.store.set("sdb-internal-v1", {at: Date.now()}); } catch(e) {}
      data = d; await Promise.all([loadChannels(), loadGaps()]); paint();
    } catch(e) {
      const m = String(e && e.message || e);
      box.innerHTML = `<section class="panel"><p style="margin:0">${/not_staff/.test(m) ? `この画面は運営の人だけが見られます（ログイン中は ${esc(A.user.email)}）。` : /ops_dashboard|function/.test(m) ? "数を返す仕組みがまだ Supabase にありません（supabase/metrics.sql を SQL Editor で実行してください）。" : "読み込めませんでした　" + esc(m)}</p></section>`;
    }
  }
  let who;
  (A ? A.ready : Promise.resolve()).then(() => { who = A && A.user ? A.user.id : null; return render(); });
  if (A) A.onChange(u => { const id = u ? u.id : null; if (who !== undefined && id !== who) { who = id; render(); } });
})();
