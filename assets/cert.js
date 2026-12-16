// 独自資格（衛星データビジネス活用、衛星データ解析実技）の、学習ページと検定の画面。
// ・my/marketer/・my/analysis/（data-page="cert"）：講座の章の一覧と進み具合、検定の申し込みへの案内
// ・courses/<講座>/exam/（data-page="examapply"）：検定の申し込み（受験料は Stripe の一回払い。Edge Function "exam"）
// ・my/exams/（data-page="exams"）：申し込みの一覧、受験票、合格証
// ・certificate/（data-page="certificate"）：合格証の照会（番号。お名前は出さない）、本人の合格証と共有のリンク、名刺・SNS 向けのバッジ
// 学習の記録は S2D.store、ログインと表の読み書きは S2D.auth（assets/sync.js）を通す。
(function(){
const $ = s => document.querySelector(s);
const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]));
const ROOT = document.body.dataset.root || "./";
const PAGE = document.body.dataset.page || "";
const SITE = new URL(ROOT, location.href).href;   // サイトのいちばん上
const yen = n => Number(n).toLocaleString("ja-JP") + "円";
const day = s => { if (!s) return ""; const d = new Date(s); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`; };
const dayEn = s => new Date(s).toLocaleDateString("en-US", {year: "numeric", month: "long", day: "numeric"});
const A = () => window.S2D && S2D.auth;

// 資格ごとの文面（合格証とバッジ）。運営：Spacify合同会社
const CERTS = {
  marketer: {
    exam: "衛星データビジネス活用検定〔仮〕", course: "衛星データビジネス活用講座", short: "ビジネス活用", sd: "SD認定 衛星データビジネス活用", badgeLines: ["衛星データ", "ビジネス活用"],
    title: "衛星データビジネス活用〔仮〕", titleEn: "Satellite Data Business Application (provisional)",
    body: name => `あなたは衛星データビジネス活用検定〔仮〕に合格し、衛星データを買う前から使い始めるまでの判断を、自ら行う知識と力を有することを証します。`,
    bodyEn: name => `This is to certify that ${name} has passed the Satellite Data Business Application examination (provisional name), and has demonstrated the knowledge and ability to make sound decisions on acquiring and applying satellite data, from defining needs to procurement and internal approval.`,
    badge: "衛星データの基礎、市場と制度、分野別の使い方、調達と商流、社内説明（稟議・予算要求）とPoCの進め方について、民間と政府・自治体の両方の立場から判断できることを示します。",
    criteria: "選択式のオンライン試験で、合格基準を満たすこと",
    // 照会のページで、採用・取引の相手に水準を伝える（course/certs.json の exam・sylLead と同じ事実だけ）
    scope: ["試験は、オンラインの実務形式の60問・90分です（事例の連問、図・グラフの読み取り、計算、並べ替え、誤り探しなど）。", "出題範囲は、衛星データの基礎・市場と制度・分野別の利活用・調達と商流・利活用戦略の5つの大分類です。", "合格の目安は正答率70%以上です。プログラミングや数式の暗記は問いません。"],
    page: "courses/marketer/",
    color: "#1f5f99", mark: "M",
    // 試験の分野（大分類。exam_items.subject）と、講座で学び直す章。分野の名前は course/certs.json の syllabus と同じ。
    // 非公開のリポジトリの ops/exam/notify.py の STUDY と同じにする（不合格の人への結果のメール）
    fields: {
      "1": ["衛星データの基礎", [["ch01", "観測の仕組み", true], ["ch02", "データと入手先"]]],
      "2": ["市場と制度", [["ch03", "市場の構造"], ["ch04", "政策と法制度"]]],
      "3": ["分野別の利活用", [["ch05", "主要分野"], ["ch06", "広がる分野"]]],
      "4": ["調達と商流", [["ch07", "価格とライセンス"], ["ch08", "発注から検収まで"]]],
      "5": ["利活用戦略", [["ch09", "課題の定義"], ["ch10", "社内説明"], ["ch11", "PoCから本導入へ"]]]
    },
    drill: ["ch12", "実務形式の総合演習（30問・45分）"], price: "月額1,480円・全講座見放題"
  },
  analysis: {
    exam: "衛星データ解析実技検定 基礎級", course: "衛星データ解析エンジニア講座", short: "解析実技", sd: "SD認定 衛星データ解析実技 基礎級", badgeLines: ["衛星データ解析", "実技 基礎級"],
    title: "衛星データ解析実技検定 基礎級", titleEn: "Satellite Data Analysis Practical Certification, Basic Level",
    body: name => `あなたは衛星データ解析実技検定 基礎級に合格し、公開の衛星データを自ら探して読み込み、指数や変化を計算して、図と説明にまとめる知識と技能を有することを証します。`,
    bodyEn: name => `This is to certify that ${name} has passed the Satellite Data Analysis Practical Certification, Basic Level, and has demonstrated the knowledge and skills to search, load and analyze open satellite data, compute indices and changes, and report the results with maps and explanations.`,
    badge: "公開の衛星データの検索と選択、雲のマスク、植生などの指数、2時期の変化の抽出と面積の計算、図と説明文の作成を、Python のノートブックで行えることを示します。",
    criteria: "知識問題（4択）と、ノートブックを使う実技の試験で、合格基準を満たすこと",
    page: "courses/analysis/",
    color: "#12314f", mark: "A"
  }
};
const ENTRY_STATUS = {pending: "お支払い待ち", paid: "申し込み済み（受験待ち）", taken: "受験済み（結果待ち）", passed: "合格", failed: "不合格", cancelled: "取り消し", refunded: "返金済み"};

async function call(action, body){
  const sb = await A().client();
  const {data, error} = await sb.functions.invoke("exam", {body: Object.assign({action}, body)});
  if (error) { let m = ""; try { const j = await error.context.json(); m = j.error + (j.message ? "（" + j.message + "）" : ""); } catch(e) {} throw new Error(m || error.message); }
  return data;
}
async function rows(table, q){
  const sb = await A().client();
  let r = sb.from(table).select(q || "*");
  const {data, error} = await r;
  if (error) throw error;
  return data || [];
}

// ---------------------------------------------------------------- 講座のホーム（my/marketer/ など）
function pageCertHome(){
  const box = $("#cert-chapters"); if (!box || !window.COURSE) return;
  const cid = box.dataset.cert, C = window.COURSE;
  const sum = () => S2D.store.get(`sdb-cert-${cid}-summary`, {}) || {};
  const last = () => S2D.store.get(`sdb-cert-${cid}-last`, null);
  const paint = () => {
    const s = sum(), member = A() && A().isMemberOf(cid), L = last();
    const chs = C.chapters.filter(c => c.kind !== "exam");
    const avg = chs.length ? Math.round(chs.reduce((a, c) => a + ((s[c.id] || {}).pct || 0), 0) / chs.length) : 0;
    const resume = L && chs.find(c => c.id === L.id);
    box.innerHTML = `<p style="margin:-4px 0 12px;font-size:14px;color:var(--muted)">全${chs.length}${cid === "analysis" ? "回" : "章"}　講座全体の進み具合 <b>${avg}%</b>${member ? "" : "　<span class=\"lock-tag\">会員</span> 会員プランで全部を学べます"}</p>
      ${resume ? `<p style="margin:0 0 12px"><a class="btn gold" href="${ROOT}learn/${cid}/#${resume.id}">続きから　${esc(unitName(cid, resume))}</a></p>` : ""}
      <ol class="cert-chs">${chs.map(c => { const x = s[c.id] || {};
        return `<li><a href="${ROOT}learn/${cid}/#${c.id}"><span class="no">${cid === "analysis" ? "第" + c.no + "回" : "第" + c.no + "章"}</span><b>${esc(c.title)}</b>
          <span class="bar"><i style="width:${x.pct || 0}%"></i></span><span class="pct">${x.pct || 0}%</span></a></li>`; }).join("")}</ol>
      ${member ? "" : `<p style="margin:12px 0 0"><a class="btn line" href="${ROOT}my/plan/?course=${cid}">会員プランを見る</a></p>`}`;
  };
  paint();
  if (A()) { A().ready.then(paint); A().onChange(paint); }
  if (S2D.store.onChange) S2D.store.onChange(k => { if (k.startsWith(`sdb-cert-${cid}-`)) paint(); });
}
const unitName = (cid, c) => (cid === "analysis" ? `第${c.no}回 ` : `第${c.no}章 `) + c.title;

// ---------------------------------------------------------------- 検定の申し込み（courses/<講座>/exam/）
async function pageExamApply(){
  const box = $("#exam-apply"); if (!box) return;
  const cid = box.dataset.cert, K = CERTS[cid];
  const qs = new URLSearchParams(location.search);
  box.innerHTML = `<p style="color:var(--muted)">読み込んでいます…</p>`;
  let rounds = [];
  // いつでも受験の回（supabase/exam_ondemand.sql。毎日1つ）は、今日の回だけを出す（始まっていない回・締切を過ぎた回は出さない）
  try { rounds = (await rows("exam_rounds")).filter(r => r.cert === cid && r.status === "open" && !(r.apply_until && Date.now() > Date.parse(r.apply_until)) && !(r.auto && r.starts_at && Date.now() < Date.parse(r.starts_at)))
    .sort((a, b) => (a.starts_at ? Date.parse(a.starts_at) : 9e15) - (b.starts_at ? Date.parse(b.starts_at) : 9e15)); } catch(e) {}
  if (rounds.some(r => r.auto)) rounds = [rounds.filter(r => r.auto).pop()];   // いつでも受験は、今日の回1つだけ
  await A().ready;
  const user = A().user;
  if (!rounds.length) { box.innerHTML = `<p>いま受け付けている回はありません。次の回の受付が始まるときに、学習ページのお知らせでお伝えします。</p>`; return; }
  if (!user) {
    box.innerHTML = `${roundsInfo(rounds)}
      <p>お申し込みには、学習ページへのログイン（メールアドレスだけ。パスワードは使いません）が要ります。</p>
      <p><a class="btn gold" href="${ROOT}login/?next=${encodeURIComponent(location.pathname.slice(new URL(SITE).pathname.length))}">ログインして申し込む</a></p>`;
    return;
  }
  let mine = [];
  try { mine = await rows("exam_entries", "id,round_id,status,exam_no"); } catch(e) {}
  const done = id => mine.find(x => x.round_id === id && x.status !== "pending");
  const avail = rounds.filter(x => !done(x.id));
  const booked = rounds.filter(x => done(x.id)).map(x => done(x.id));
  const bookedNote = booked.length ? `<p class="ok-note">お申し込み済みの回　${booked.map(b => `${esc((rounds.find(x => x.id === b.round_id) || {}).title || "")}（受験番号 <b>${esc(b.exam_no || "")}</b>、<a href="${ROOT}my/exams/?ticket=${b.id}">受験票</a>）`).join("、")}</p>` : "";
  if (!avail.length) { box.innerHTML = roundsInfo(rounds) + bookedNote; return; }
  const want = qs.get("round");
  let r = avail.find(x => x.id === want) || avail[0];
  const pick = avail.length > 1 ? `<fieldset class="ex-rounds" style="border:1px solid var(--line,#d8dee6);border-radius:8px;padding:10px 12px;margin:0 0 12px"><legend style="font-size:14px;font-weight:700;padding:0 4px">受ける回を選ぶ</legend>
      ${avail.map(x => `<label class="check" style="margin:6px 0"><input type="radio" name="round" value="${esc(x.id)}"${x.id === r.id ? " checked" : ""}> <span>${esc(roundDate(x) || x.title)}<br><small style="color:var(--muted)">申し込みの締切 ${esc(closeText(x))}</small></span></label>`).join("")}
    </fieldset>` : "";
  box.innerHTML = roundsInfo([r]) + bookedNote + `
    ${qs.get("cancel") ? `<p class="soon-note">お支払いは取り消されました。もう一度お申し込みいただけます。</p>` : ""}
    <form id="ex-form" class="form" style="margin-top:14px">
      ${pick}
      <label>合格証に載せるお名前<span class="req">必須</span><input type="text" name="name" required maxlength="40" autocomplete="name" placeholder="たとえば 衛星 太郎"></label>
      <label>英語の合格証に載せるお名前（ローマ字）<span class="req">必須</span><input type="text" name="name_en" required maxlength="60" pattern="[A-Za-z][A-Za-z .'\\-]*" autocomplete="name" placeholder="たとえば Taro Eisei"></label>
      <p style="font-size:13px;color:var(--muted);margin:0 0 10px">お名前は、受験票と合格証にそのまま載ります。受験は、お支払いのあとすぐ学習ページの受験の一覧に出る受験コード（お一人ずつ。メールでもお送りします）で、試験会場のページに入って受けます。${r.auto ? "お申し込みの日から14日以内なら、平日も土日もいつでも始められます。合否は提出のあと自動で判定し、メールでお知らせします。" : ""}前に受けた日から30日のあいだは、次の回に申し込めません。</p>
      <p class="no-refund" style="margin:0 0 10px;padding:10px 12px;border:1px solid #e0a21b;border-radius:8px;background:#fff8e6;font-size:14px"><b>お申し込み後の返金はできません。</b>お支払いのあとは、ご都合による取り消し・受験しなかった場合も含めて、受験料はお返しできません（当社の都合で試験を中止した場合を除きます）。</p>
      <label class="check"><input type="checkbox" name="agree" required> <span>お申し込み後の返金はできないことを確かめ、<a href="#rules">受験の決まり</a>と<a href="${ROOT}terms/#exam" target="_blank" rel="noopener">利用規約</a>に同意します</span></label>
      <p style="margin:14px 0 0"><button class="btn gold" type="submit">受験料 ${yen(r.fee)}（税込）を支払って申し込む</button></p>
      <p id="ex-msg" style="font-size:13.5px;margin:8px 0 0"></p>
      <p style="font-size:12.5px;color:var(--muted);margin:8px 0 0">お支払いは Stripe の画面で行います（クレジットカード）。カードの番号は当方に届きません。</p>
    </form>`;
  box.querySelectorAll('input[name="round"]').forEach(el => el.onchange = () => {
    r = avail.find(x => x.id === el.value) || r;
    const dl = box.querySelector("dl.kv"); if (dl) dl.outerHTML = roundsInfo([r]);
  });
  $("#ex-form").onsubmit = async ev => {
    ev.preventDefault();
    const f = new FormData(ev.target), msg = $("#ex-msg"), btn = ev.target.querySelector("button");
    btn.disabled = true; msg.textContent = "お支払いの画面を用意しています…";
    try {
      const d = await call("checkout", {round: r.id, name: f.get("name"), name_en: f.get("name_en"), back: SITE + "my/exams/", aff: window.S2D.store.affCode ? window.S2D.store.affCode() : ""});
      location.href = d.url;
    } catch(e) {
      btn.disabled = false;
      msg.style.color = "var(--ng)";
      msg.textContent = /already/.test(e.message) ? "この回には、もうお申し込み済みです。" : /closed/.test(e.message) ? "この回の申し込みは締め切りました。ページを開き直して、もう一度お申し込みください。" : /retake/.test(e.message) ? "前に受けた日から30日のあいだは、次の回に申し込めません。" + e.message.replace(/^retake：?/, "") :  /name/.test(e.message) ? "お名前を確かめてください（英語のお名前はローマ字で）。" : "申し込みの画面を開けませんでした。少し時間をおいてお試しください。（" + e.message + "）";
    }
  };
}
const WD = "日月火水木金土";
// 日時は日本時間で出す（受験者の端末の時計が日本でなくても同じに見えるよう、+9時間して UTC で読む）
const jst = s => { const d = new Date(Date.parse(s) + 9 * 3600000); return {y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: WD[d.getUTCDay()], t: `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}`}; };
function roundDate(r){ if (!r.starts_at) return ""; const a = jst(r.starts_at); return `${a.m}月${a.d}日（${a.w}）${a.t} 開始`; }
function closeText(r){ if (!r.apply_until) return "決まりしだいお知らせします"; const a = jst(r.apply_until); return `${a.m}月${a.d}日（${a.w}）${a.t}`; }
function roundInfo(r){
  return `<dl class="kv"><dt>試験</dt><dd>${esc(r.title)}</dd><dt>受験料</dt><dd>${yen(r.fee)}（税込・一回払い）</dd><dt>${r.starts_at && !r.auto ? "日時" : "受験期間"}</dt><dd>${esc(r.window_text)}</dd>${r.apply_until && !r.auto ? `<dt>申し込みの締切</dt><dd>${esc(closeText(r))}（日本時間）</dd>` : ""}</dl>`;
}
// 受け付け中の回が並ぶときは、まとめて1つの表にする
function roundsInfo(list){
  if (list.length <= 1) return list.map(roundInfo).join("");
  const r = list[0];
  return `<dl class="kv"><dt>試験</dt><dd>${esc(CERTS[r.cert] ? CERTS[r.cert].exam : r.title)}</dd><dt>受験料</dt><dd>${yen(r.fee)}（税込・一回払い）</dd><dt>受け付け中の回</dt><dd>${list.map(x => `${esc(roundDate(x) || x.title)}<small style="color:var(--muted)">（締切 ${esc(closeText(x))}）</small>`).join("<br>")}</dd></dl>`;
}

// ---------------------------------------------------------------- 申し込みの一覧・受験票・合格証（my/exams/）
async function pageExams(){
  const box = $("#exams"); if (!box) return;
  const qs = new URLSearchParams(location.search);
  await A().ready;
  if (!A().user) { box.innerHTML = `<p>申し込みと合格証を見るには、ログインしてください。</p><p><a class="btn gold" href="${ROOT}login/?next=my%2Fexams%2F">ログインする</a></p>`; return; }
  box.innerHTML = `<p style="color:var(--muted)">読み込んでいます…</p>`;
  // 支払いのあとに戻ってきたとき：支払いを確かめて、受験番号を付ける
  if (qs.get("entry")) { try { await call("confirm", {entry: qs.get("entry")}); } catch(e) {} }
  let list = [], rounds = [], certs = [];
  try { [list, rounds, certs] = await Promise.all([rows("exam_entries"), rows("exam_rounds"), rows("certificates")]); } catch(e) { box.innerHTML = `<p>読み込めませんでした。少し時間をおいて開き直してください。</p>`; return; }
  // 支払いの済んでいない行は、念のため Stripe に確かめる
  const pend = list.filter(x => x.status === "pending" && x.stripe_session_id);
  if (pend.length) { await Promise.all(pend.map(x => call("confirm", {entry: x.id}).catch(() => null))); list = await rows("exam_entries"); }
  const R = id => rounds.find(r => r.id === id) || {};
  // いつでも受験：受験コードは、受験票を開いたその場で付けて見せる（supabase/exam_now.sql の exam_my_code。メールでも届く）
  await Promise.all(list.filter(x => x.status === "paid" && !x.access_code && R(x.round_id).auto && canTake(x, R(x.round_id))).map(async x => {
    try { const {data} = await (await A().client()).rpc("exam_my_code", {p_entry: x.id}); if (data) x.access_code = data; } catch(e) {}
  }));
  const ticket = qs.get("ticket") || (qs.get("paid") ? qs.get("entry") : "");
  const t = ticket && list.find(x => x.id === ticket && x.exam_no);
  if (t) return renderTicket(box, t, R(t.round_id));
  const paidNote = qs.get("paid") ? `<p class="ok-note">お申し込みありがとうございます。お支払いを確かめています。受験番号が出ないときは、少し待ってから開き直してください。</p>` : "";
  // 確定した結果（合否と、分野ごとの理解の目安 A〜C）。点数と問題ごとの正誤は出さない
  const levels = {}, results = {};
  await Promise.all(list.filter(x => x.decided_at).map(async x => { try { const {data} = await (await A().client()).rpc("exam_my_result", {p_entry: x.id}); if (data && data.levels) { levels[x.id] = data.levels; results[x.id] = data; } } catch(e) {} }));
  const fname = (x, k) => { const f = ((CERTS[x.cert] || {}).fields || {})[k]; return f ? `分野${esc(k)}（${esc(f[0])}）` : `分野${esc(k)}`; };
  const lv = x => levels[x.id] ? `<br><span style="font-size:13px">分野ごとの理解の目安　${Object.keys(levels[x.id]).sort().map(k => `${fname(x, k)} ${esc(levels[x.id][k])}`).join("　")}（A＝よく理解している、B＝おおむね理解している、C＝見直しが必要）</span>` : "";
  // 不合格だった回のうち、いちばん新しいものについて、学び直す章と、次に申し込める回を出す
  const lastFail = list.filter(x => x.status === "failed" && results[x.id]).sort((a, b) => String(b.decided_at).localeCompare(String(a.decided_at)))[0];
  let member = false;
  if (lastFail) { try { const {data} = await (await A().client()).rpc("is_member_of", {p_course: lastFail.cert}); member = !!data; } catch(e) {} }
  const study = lastFail ? studyPanel(lastFail, results[lastFail.id], rounds, member) : "";
  box.innerHTML = paidNote + study + `<section class="panel"><h2>検定の申し込み</h2>
    ${list.length ? `<table class="plan-terms"><tbody>${list.map(x => `<tr><th>${esc(R(x.round_id).title || x.round_id)}</th>
      <td>${esc(x.auto_note === "retake" ? "判定なし（操作の記録が多かったため。無料の受け直しを用意しました）" : x.retake_of && x.status === "paid" ? "申し込み済み（無料の受け直し）" : ENTRY_STATUS[x.status] || x.status)}${x.exam_no ? `　受験番号 <b>${esc(x.exam_no)}</b>` : ""}${lv(x)}
      ${x.exam_no ? `<br><a href="?ticket=${x.id}">受験票を見る・印刷する</a>${canTake(x, R(x.round_id)) ? (x.access_code ? `<br>受験コード <b class="t-code">${esc(fmtCode(x.access_code))}</b> <a class="btn gold small" href="${ROOT}exam/room/?code=${encodeURIComponent(x.access_code)}">試験会場へ</a>` : ` <a class="btn gold small" href="${ROOT}exam/room/">試験会場へ（受験コードを入れる）</a>`) : ""}` : x.status === "pending" ? `<br><a href="${ROOT}courses/${x.cert}/exam/">お支払いに進む</a>` : ""}</td></tr>`).join("")}</tbody></table>`
      : `<p>まだ申し込みはありません。</p>`}
    <p style="margin:12px 0 0;font-size:14px"><a href="${ROOT}courses/marketer/exam/">衛星データビジネス活用検定〔仮〕に申し込む</a>　<a href="${ROOT}courses/analysis/exam/">衛星データ解析実技検定 基礎級に申し込む</a></p></section>
    <section class="panel"><h2>合格証とデジタルバッジ</h2>
    ${certs.length ? `<ul class="cert-list">${certs.map(c => `<li><a href="${ROOT}certificate/?id=${encodeURIComponent(c.id)}">${esc(c.title)}（${esc(c.id)}、${day(c.issued_on)}）</a></li>`).join("")}</ul>`
      : `<p style="margin:0;color:var(--muted)">合格すると、ここに合格証とデジタルバッジが並びます。</p>`}</section>`;
}
// 不合格だった人へ：分野ごとの目安から、講座で学び直す章と、次に申し込める回を出す（2026-12-12）。
// C の分野を先に、次に B の分野。点数と問題ごとの正誤は出さない（exam_my_result が返さない）
function studyPanel(x, res, rounds, member){
  const K = CERTS[x.cert] || {}, F = K.fields;
  const lv = res.levels || {};
  const keys = Object.keys(lv).sort();
  const weak = keys.filter(k => lv[k] === "C").concat(keys.filter(k => lv[k] === "B"));
  const after = res.retake_after ? Date.parse(res.retake_after) : 0;
  const next = rounds.filter(r => r.cert === x.cert && r.status === "open" && (!r.starts_at || Date.parse(r.starts_at) > after))
    .sort((a, b) => String(a.starts_at || "9").localeCompare(String(b.starts_at || "9")))[0];
  // いつでも受験（supabase/exam_ondemand.sql）：その日の回は毎日0時にできるので、申し込めるのは30日後の翌日から
  const auto = rounds.some(r => r.cert === x.cert && r.auto);
  const learn = ch => `${ROOT}learn/${x.cert}/#${ch}`;
  const chLink = ([ch, t, free]) => `<a href="${learn(ch)}">第${Number(ch.slice(2))}章 ${esc(t)}</a>${free ? "（無料）" : ""}`;
  const rows = F ? weak.map(k => `<li><b>${esc(lv[k] === "C" ? "まず見直す" : "余裕があれば")}</b>　分野${esc(k)}（${esc(F[k] ? F[k][0] : "")}）　${F[k] ? F[k][1].map(chLink).join("、") : ""}</li>`).join("") : "";
  return `<section class="panel"><h2>次の回に向けて</h2>
    <p style="margin:0 0 8px">前回の結果から、講座で学び直すとよい章です。各章の終わりの実務演習と章末問題は、本番と同じ形の問題です。</p>
    ${rows ? `<ul style="margin:0 0 8px;padding-left:1.2em">${rows}</ul>` : ""}
    ${K.drill ? `<p style="margin:0 0 8px">仕上げに、<a href="${learn(K.drill[0])}">第${Number(K.drill[0].slice(2))}章 ${esc(K.drill[1])}</a>で、本番と同じ形で時間を計って解いてみてください。</p>` : ""}
    ${member ? "" : `<p style="margin:0 0 8px;font-size:14px">第1章はだれでも無料で読めます。第2章からは会員プラン（${esc(K.price || "月額1,480円・全講座見放題")}・税込）で読めます。<a href="${ROOT}my/plan/">会員プランを見る</a></p>`}
    <p style="margin:0;font-size:14px">${auto ? `${after ? `次は、${day(after + 86400000)}から申し込めます（前に受けた日から30日あけます）。` : ""}<a href="${ROOT}courses/${esc(x.cert)}/exam/">申し込みのページ</a>から、その日以降の好きな日に申し込めます。` : `${after ? `次は、${day(after)}より後に始まる回に申し込めます（前に受けた日から30日あけます）。` : ""}${next ? `受付中の回は <a href="${ROOT}courses/${esc(x.cert)}/exam/">${esc(next.title || "次の回")}</a>` : "次の回の受付が始まったら、メールでお知らせします。"}`}</p></section>`;
}
// 受験期間の中で、支払い済み（受験の途中も含む）なら「受験する」を出す。受けられるかの最後の判断はサーバー（exam_start）
function canTake(x, r){
  const now = Date.now();
  return x.status === "paid" && r.starts_at && r.ends_at && r.minutes && now >= Date.parse(r.starts_at) && now <= Date.parse(r.ends_at);
}
// 受験コードの見せ方（ABCD-2345-EFGH）
function fmtCode(c){ return String(c || "").replace(/(.{4})(?=.)/g, "$1-"); }
function renderTicket(box, t, r){
  const K = CERTS[t.cert] || {};
  box.innerHTML = `<div class="ticket" id="ticket">
    <p class="t-eyebrow">受験票</p><h2>${esc(r.title || K.exam)}</h2>
    <dl class="kv"><dt>受験番号</dt><dd class="t-no">${esc(t.exam_no)}</dd><dt>お名前</dt><dd>${esc(t.name)}（${esc(t.name_en)}）</dd>
      <dt>受験期間</dt><dd>${esc(r.window_text || "決まりしだいお知らせします")}</dd><dt>受け方</dt><dd>${r.auto ? `オンライン受験（自宅や職場から）。受験期間の中なら、平日も土日も好きなときに始められます${r.minutes ? `（始めてから${Number(r.minutes)}分）` : ""}` : "オンライン受験（自宅や職場から）。決めた日時に一斉に受けます。日時は決まりしだいお知らせします"}</dd>
      <dt>${r.auto ? "受けるときに用意するもの" : "当日に用意するもの"}</dt><dd>パソコンかスマートフォンと、安定したインターネット。${r.auto ? (t.access_code && canTake(t, r) ? "下の受験コード（メールでもお送りします）" : "メールで届く受験コード") : "試験の2日前にメールで届く受験コード"}</dd>
      ${r.auto && t.access_code && canTake(t, r) ? `<dt>受験コード</dt><dd class="t-no">${esc(fmtCode(t.access_code))}<br><a class="btn gold small no-print" href="${ROOT}exam/room/?code=${encodeURIComponent(t.access_code)}">試験会場へ（このコードで入る）</a><br><span style="font-size:13px">お一人だけ・この回だけ使えるコードです。ほかの人に渡さないでください。</span></dd>` : ""}
      <dt>受験料</dt><dd>${t.amount ? yen(t.amount) + "（お支払い済み）" : "お支払い済み"}　${t.paid_at ? day(t.paid_at) : ""}</dd></dl>
    <p class="t-note">この受験票は、受験のときに受験番号を確かめるために使います。印刷するか、画面を保存しておいてください。運営会社　Spacify合同会社</p></div>
    <p class="no-print" style="margin-top:14px"><button class="btn gold" type="button" onclick="print()">印刷する</button> <a class="btn line" href="${ROOT}my/exams/">申し込みの一覧へ</a></p>`;
}

// ---------------------------------------------------------------- 合格証の照会と表示（certificate/）
// 出すものは見る人で変える（supabase/exams.sql の verify_certificate）
//  ・番号だけ（会社の照会、名刺の QR）：本物か・資格の名前・合格日。お名前は出さない。お名前を入れると、一致したかだけを返す
//  ・本人が配った共有のリンク（?id=…&k=…）：お名前つきの合格証
//  ・ログインした本人：合格証、共有のリンク、名刺・履歴書に書く文、バッジ（丸・名刺用の横長）
// お名前は URL に入れない（照会の画面の中だけで送る）
async function pageCertificate(){
  const box = $("#certificate"); if (!box) return;
  const qs = new URLSearchParams(location.search);
  const id = (qs.get("id") || "").trim().toUpperCase(), key = (qs.get("k") || "").trim();
  if (!id) return verifyForm(box, "");
  box.innerHTML = `<p style="color:var(--muted)">確かめています…</p>`;
  let c = null, own = false;
  try {
    await A().ready;
    const sb = await A().client();
    if (A().user) { const {data} = await sb.from("certificates").select("*").eq("id", id); if (data && data[0]) { c = data[0]; own = true; } }
    if (!c) { const {data} = await sb.rpc("verify_certificate", {p_id: id, p_key: key || null}); c = data && data[0]; }
  } catch(e) {}
  if (!c) return verifyForm(box, `合格証の番号「${esc(id)}」は見つかりませんでした。番号（英字・数字・ハイフン）を確かめてください。`, id);
  const K = CERTS[c.cert] || CERTS.marketer;
  const vurl = verifyUrl(c.id);
  document.title = `${c.title} 合格証の照会（${c.id}）｜Satellite to Decision`;
  if (!own && !c.shared) return renderVerify(box, c, K);
  const shareUrl = c.share_key ? vurl + "&k=" + encodeURIComponent(c.share_key) : location.href;
  box.innerHTML = `${statusNote(c, K)}
    <div class="cert-tabs no-print" role="tablist"><button type="button" data-lang="ja" aria-selected="true">日本語</button><button type="button" data-lang="en" aria-selected="false">English</button></div>
    <div class="certsheet" id="sheet-ja">${sheetJa(c, K, vurl)}</div>
    <div class="certsheet" id="sheet-en" hidden>${sheetEn(c, K, vurl)}</div>
    ${own ? ownerTools(c, K, vurl, shareUrl) : `<p class="no-print" style="font-size:13px;color:var(--muted);margin-top:14px">${aboutCert(K)}</p>`}`;
  box.querySelectorAll("[data-lang]").forEach(b => b.onclick = () => {
    box.querySelectorAll("[data-lang]").forEach(x => x.setAttribute("aria-selected", String(x === b)));
    $("#sheet-ja").hidden = b.dataset.lang !== "ja"; $("#sheet-en").hidden = b.dataset.lang !== "en";
  });
  if (own) bindOwner(box, c, K, vurl);
}
const verifyUrl = id => SITE + "certificate/?id=" + encodeURIComponent(id);
const sdName = K => K.sd || K.title;
const aboutCert = K => `${esc(sdName(K))}は、Spacify合同会社（Satellite to Decision）が独自に認定するもので、サテライトデータビジネス検定（外部の検定）とは別のものです。`;
function statusNote(c, K){
  return c.revoked ? `<p class="soon-note" style="border-color:var(--red)"><b>この合格証は取り消されています。</b>${esc(sdName(K))}の合格者としては扱えません。</p>`
    : `<p class="ok-note no-print">この合格証は、Spacify合同会社が発行した有効なものです（${day(c.issued_on)} 発行）。</p>`;
}
// 番号での照会の結果（お名前は出さない）
function renderVerify(box, c, K, name, match){
  const ok = !c.revoked;
  box.innerHTML = `<div class="m-cols wide-side"><div><section class="panel cert-verify ${ok ? "is-ok" : "is-ng"}">
    <p class="cv-status">${ok ? "✓ 有効な合格証です" : "× この合格証は取り消されています"}</p>
    <dl class="kv"><dt>合格証の番号</dt><dd><b>${esc(c.id)}</b></dd>
      <dt>認定</dt><dd>${esc(sdName(K))}<br><small style="color:var(--muted)">${esc(c.title)}に合格</small></dd>
      <dt>合格日</dt><dd>${day(c.issued_on)}</dd><dt>発行</dt><dd>Spacify合同会社（Satellite to Decision）</dd>
      ${name != null ? `<dt>お名前</dt><dd>${match ? `<b class="cv-yes">一致しました</b>（入れたお名前は ${esc(name)}）` : `<b class="cv-no">一致しませんでした</b>（入れたお名前は ${esc(name)}）<br><small>旧姓・通称・ローマ字の綴りの違いのこともあります。ご本人に、合格証の共有のリンクをお尋ねください。</small>`}</dd>` : ""}</dl>
    <form class="form cv-name" id="cv-name" style="margin-top:14px"><label>履歴書などのお名前と照らし合わせる<input name="name" maxlength="60" autocomplete="off" placeholder="たとえば 衛星 太郎　または　Taro Eisei"></label>
      <p style="margin:8px 0 0"><button class="btn gold small" type="submit">一致するか確かめる</button></p>
      <p style="font-size:12.5px;color:var(--muted);margin:6px 0 0">合格証に載るお名前は表示しません。入れたお名前が一致するかだけをお答えします（空白や大文字・小文字の違いは問いません）。入れたお名前は保存しません。</p></form>
  </section>
  <p style="font-size:14px"><a href="./">別の番号を確かめる</a></p></div>
  <div><section class="panel" style="font-size:14px"><h2 style="font-size:17px">この認定が示すこと</h2><p style="margin:0 0 8px">${esc(K.badge)}</p>
    ${K.scope ? `<ul class="cv-scope" style="margin:0 0 8px;padding-left:1.2em">${K.scope.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : `<p style="margin:0 0 8px;color:var(--muted)">取得の条件は、${esc(K.criteria)}。</p>`}
    <p style="margin:0 0 8px;color:var(--muted)">有効期限はありません。得点は公開しません。</p>
    ${K.page ? `<p style="margin:0 0 8px"><a href="${ROOT}${K.page}syllabus/">出題範囲（シラバス）を見る</a>　<a href="${ROOT}${K.page}">資格と講座の紹介</a></p>` : ""}
    <p style="margin:0;color:var(--muted)">${aboutCert(K)}</p></section>
  <section class="panel" style="font-size:13.5px;color:var(--muted)"><h2 style="font-size:16px;color:inherit">照会で表示するもの</h2>
    <p style="margin:0">番号だけで分かるのは、本物か（有効か取り消しか）・認定の名前・合格日です。お名前は、ご本人が共有のリンクを渡した相手にだけ表示します。照合は、ご本人が申し込みのときに届け出たお名前と比べます。</p></section></div></div>`;
  $("#cv-name").onsubmit = async ev => {
    ev.preventDefault();
    const nm = String(new FormData(ev.target).get("name") || "").trim(); if (!nm) return;
    const btn = ev.target.querySelector("button"); btn.disabled = true;
    try { const sb = await A().client(); const {data} = await sb.rpc("verify_certificate", {p_id: c.id, p_name: nm}); const r = data && data[0]; if (r) return renderVerify(box, r, K, nm, !!r.name_match); } catch(e) {}
    btn.disabled = false;
  };
}
function verifyForm(box, err, id){
  box.innerHTML = `<div class="m-cols wide-side"><div><section class="panel"><h2>合格証の照会</h2>
    <p style="font-size:14px">${esc(CERTS.marketer.sd)}・${esc(CERTS.analysis.sd)}の合格証の番号（たとえば SDM-2027-00001）を入れると、Spacify合同会社が発行した有効な合格証かを確かめられます。採用や配属のときの確認にお使いください。</p>
    ${err ? `<p class="soon-note" style="border-color:var(--red)">${err}</p>` : ""}
    <form class="form" method="get"><label>合格証の番号<input name="id" required maxlength="30" value="${esc(id || "")}" placeholder="SDM-2027-00001" autocapitalize="characters" spellcheck="false"></label>
    <p style="margin:10px 0 0"><button class="btn gold" type="submit">確かめる</button></p></form>
    <p style="font-size:13px;color:var(--muted);margin:12px 0 0">結果のページで、履歴書などのお名前と一致するかも確かめられます。</p></section></div>
  <div><section class="panel" style="font-size:13.5px;color:var(--muted)"><h2 style="font-size:16px;color:inherit">照会で表示するもの</h2>
    <p style="margin:0 0 8px">本物か（有効か取り消しか）・認定の名前・合格日だけです。お名前と得点は表示しません。お名前は、入れたものと一致するかだけをお答えします。</p>
    <p style="margin:0">SD認定は Spacify合同会社（Satellite to Decision）の独自の認定で、サテライトデータビジネス検定（外部の検定）とは別のものです。</p></section>
  <section class="panel" style="font-size:13.5px"><h2 style="font-size:16px">${esc(CERTS.marketer.sd)}が示すこと</h2>
    <p style="margin:0 0 6px">${esc(CERTS.marketer.badge)}</p>
    <ul style="margin:0 0 8px;padding-left:1.2em;color:var(--muted)">${CERTS.marketer.scope.map(t => `<li>${esc(t)}</li>`).join("")}</ul>
    <p style="margin:0"><a href="${ROOT}${CERTS.marketer.page}syllabus/">出題範囲（シラバス）を見る</a>　<a href="${ROOT}${CERTS.marketer.page}">資格と講座の紹介</a></p></section></div></div>`;
}
// 本人だけ：共有のリンク、名刺・履歴書に書く文、バッジ
function ownerTools(c, K, vurl, shareUrl){
  const d = new Date(c.issued_on);
  const li = "https://www.linkedin.com/profile/add?" + new URLSearchParams({startTask: "CERTIFICATION_NAME", name: sdName(K), organizationName: "Spacify合同会社", issueYear: String(d.getFullYear()), issueMonth: String(d.getMonth() + 1), certUrl: shareUrl, certId: c.id});
  const share = `${sdName(K)}（${c.title}）に合格しました。 #衛星データ #宇宙ビジネス`;
  return `<section class="panel cert-owner no-print"><h2>名刺・履歴書・SNS に載せる</h2>
    <p style="margin:-4px 0 14px;font-size:13.5px;color:var(--muted)">この欄は、ログインしているご本人にだけ見えています。</p>
    <div class="co-grid">
      <div><h3>会社などに確かめてもらう</h3><p class="co-note">番号と照会のページを伝えます。照会では、お名前は出ず、本物か・認定の名前・合格日だけが分かります（お名前は、入れたものと一致するかだけ）。</p>
        <p class="co-url"><code id="co-vurl">${esc(vurl)}</code> <button class="btn line small" type="button" data-copy="co-vurl">写す</button></p></div>
      <div><h3>お名前つきの合格証を見せる</h3><p class="co-note">このリンクを渡した相手だけが、お名前つきの合格証を見られます。広まってほしくなくなったら、作り直すと前のリンクではお名前が見えなくなります。</p>
        <p class="co-url"><code id="co-surl">${esc(shareUrl)}</code> <button class="btn line small" type="button" data-copy="co-surl">写す</button> <button class="btn line small" type="button" id="co-reset">リンクを作り直す</button></p></div>
    </div>
    <h3>名刺・履歴書・メールの署名に書く文</h3>
    <textarea id="co-text" class="co-text" rows="4" readonly>${esc(cardText(c, K, vurl))}</textarea>
    <p style="margin:6px 0 0"><button class="btn line small" type="button" data-copy="co-text">文を写す</button> <span class="co-note">SD認定と書くときは、当社独自の認定でサテライトデータビジネス検定とは別のものだと、同じところに添えてください。</span></p>
    <h3>バッジ</h3>
    <div class="cert-badge-row"><div class="cert-badge">${badgeSVG(c, K)}</div>
      <div><p style="margin:0 0 4px;font-weight:700">丸いバッジ（SNS のプロフィール・投稿に）</p><p class="co-note">${esc(K.badge)}</p>
      <p style="margin:8px 0 0;display:flex;gap:8px;flex-wrap:wrap"><button class="btn gold small" type="button" id="b-png">PNG</button><button class="btn line small" type="button" id="b-svg">SVG</button>
      <a class="btn line small" href="${li}" target="_blank" rel="noopener">LinkedIn に資格を追加</a>
      <a class="btn line small" href="https://x.com/intent/post?${new URLSearchParams({text: share, url: vurl})}" target="_blank" rel="noopener">X で共有</a></p></div></div>
    <div class="cert-card-row"><div class="cert-card">${cardSVG(c, K, vurl)}</div>
      <div><p style="margin:0 0 4px;font-weight:700">横長のバッジ（名刺・メールの署名・資料に）</p><p class="co-note">右の QR コードを読むと、番号の照会のページが開きます（お名前は出ません）。名刺には幅 3cm 以上で載せると読み取りやすくなります。</p>
      <p style="margin:8px 0 0;display:flex;gap:8px;flex-wrap:wrap"><button class="btn gold small" type="button" id="c-png">PNG</button><button class="btn line small" type="button" id="c-svg">SVG</button>
      <button class="btn line small" type="button" onclick="print()">合格証を印刷する（PDF に保存）</button></p></div></div>
    <p class="co-note" style="margin-top:14px">${aboutCert(K)}</p></section>`;
}
function cardText(c, K, vurl){
  const d = new Date(c.issued_on);
  return `${sdName(K)}（${d.getFullYear()}年${d.getMonth() + 1}月取得、合格証番号 ${c.id}）\n※Spacify合同会社の独自の認定です（サテライトデータビジネス検定とは別のものです）\n照会 ${vurl}`;
}
function bindOwner(box, c, K, vurl){
  box.querySelectorAll("[data-copy]").forEach(b => b.onclick = async () => {
    const el = document.getElementById(b.dataset.copy), t = el.value != null && el.tagName === "TEXTAREA" ? el.value : el.textContent;
    try { await navigator.clipboard.writeText(t); } catch(e) { if (el.select) el.select(); }
    const o = b.textContent; b.textContent = "写しました"; setTimeout(() => b.textContent = o, 1500);
  });
  $("#co-reset").onclick = async ev => {
    const b = ev.target;
    if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "もう一度押すと作り直します"; return; }
    b.disabled = true;
    try { const sb = await A().client(); const {data, error} = await sb.rpc("cert_reset_share", {p_id: c.id}); if (error) throw error;
      c.share_key = data; $("#co-surl").textContent = vurl + "&k=" + encodeURIComponent(data); b.textContent = "作り直しました"; }
    catch(e) { b.textContent = "作り直せませんでした"; }
  };
  const svg = badgeSVG(c, K), card = cardSVG(c, K, vurl);
  $("#b-svg").onclick = () => save(new Blob([svg], {type: "image/svg+xml"}), `badge-${c.id}.svg`);
  $("#b-png").onclick = () => png(svg, 1000, 1000, `badge-${c.id}.png`);
  $("#c-svg").onclick = () => save(new Blob([card], {type: "image/svg+xml"}), `card-badge-${c.id}.svg`);
  $("#c-png").onclick = () => png(card, 1800, 600, `card-badge-${c.id}.png`);
}
function png(svg, w, h, name){
  const img = new Image();
  img.onload = () => { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const g = cv.getContext("2d"); g.drawImage(img, 0, 0, w, h); cv.toBlob(b => save(b, name)); };
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
function sheetJa(c, K, url){
  return `<p class="cs-kind">合格証</p><p class="cs-name">${esc(c.name)} 殿</p>
    <p class="cs-body">${esc(K.body(c.name))}</p>
    <p class="cs-title">${esc(c.title)}</p>
    <dl class="cs-meta"><dt>合格日</dt><dd>${day(c.issued_on)}</dd><dt>合格証の番号</dt><dd>${esc(c.id)}</dd><dt>照会のページ</dt><dd>${esc(url)}</dd></dl>
    <p class="cs-issuer">Spacify合同会社<br><small>Satellite to Decision</small></p>`;
}
function sheetEn(c, K, url){
  const nm = c.name_en || c.name;
  return `<p class="cs-kind">Certificate of Achievement</p><p class="cs-name">${esc(nm)}</p>
    <p class="cs-body">${esc(K.bodyEn(nm))}</p>
    <p class="cs-title">${esc(c.title_en)}</p>
    <dl class="cs-meta"><dt>Date</dt><dd>${dayEn(c.issued_on)}</dd><dt>Certificate No.</dt><dd>${esc(c.id)}</dd><dt>Verify</dt><dd>${esc(url)}</dd></dl>
    <p class="cs-issuer">Spacify LLC<br><small>Satellite to Decision</small></p>`;
}
const JP = "Hiragino Sans,Hiragino Kaku Gothic ProN,Helvetica Neue,Arial,Meiryo,sans-serif", EN = "Helvetica Neue,Arial,sans-serif";
// 丸いバッジ（SNS 向け）。お名前は入れない。外から書体を読み込まないので、端末の書体で描く
function badgeSVG(c, K){
  const y = new Date(c.issued_on).getFullYear();
  const lines = K.badgeLines || [K.title];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400" role="img" aria-label="${esc(sdName(K))} デジタルバッジ">
<defs><path id="arc" d="M60,200 a140,140 0 1,1 280,0"/></defs>
<circle cx="200" cy="200" r="196" fill="#e0a21b"/><circle cx="200" cy="200" r="184" fill="${K.color}"/>
<circle cx="200" cy="200" r="150" fill="none" stroke="#e0a21b" stroke-width="2" stroke-dasharray="3 7"/>
<text font-family="${EN}" font-size="16" font-weight="700" letter-spacing="4" fill="#fff"><textPath href="#arc" startOffset="50%" text-anchor="middle">SATELLITE TO DECISION</textPath></text>
<g transform="translate(200 112)"><ellipse rx="46" ry="13" fill="none" stroke="#e0a21b" stroke-width="2.5" transform="rotate(-18)"/><circle r="18" fill="#fff"/><circle cx="42" cy="-12" r="5" fill="#e0a21b"/></g>
<text x="200" y="170" font-family="${JP}" font-size="19" font-weight="700" letter-spacing="3" fill="#e0a21b" text-anchor="middle">SD認定</text>
${lines.map((l, i) => `<text x="200" y="${212 + i * 32 - (lines.length - 1) * 8}" font-family="${JP}" font-size="26" font-weight="700" fill="#fff" text-anchor="middle">${esc(l)}</text>`).join("")}
<text x="200" y="${272 + lines.length * 6}" font-family="${EN}" font-size="15" fill="#cfe0f0" text-anchor="middle">${esc(c.id)}</text>
<text x="200" y="${302 + lines.length * 6}" font-family="${EN}" font-size="22" font-weight="700" fill="#e0a21b" text-anchor="middle">${y}</text>
</svg>`;
}
// 横長のバッジ（名刺・メールの署名向け）。右に照会のページの QR コード（assets/vendor/qrcode-generator）
function cardSVG(c, K, vurl){
  const d = new Date(c.issued_on);
  const title = (K.sd || "").replace(/^SD認定\s*/, "") || K.title;
  let qr = "";
  if (window.qrcode) {
    const q = qrcode(0, "M"); q.addData(vurl); q.make();
    const n = q.getModuleCount(), size = 220, m = size / (n + 8), x0 = 640 + (260 - size) / 2, y0 = (300 - size) / 2 - 8;
    let path = "";
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) path += `M${(x0 + (k + 4) * m).toFixed(2)} ${(y0 + (r + 4) * m).toFixed(2)}h${m.toFixed(2)}v${m.toFixed(2)}h-${m.toFixed(2)}z`;
    qr = `<rect x="${x0}" y="${y0}" width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#12314f"/>
<text x="${640 + 130}" y="${y0 + size + 18}" font-family="${JP}" font-size="14" fill="#5b6b7b" text-anchor="middle">番号で照会できます</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 300" width="900" height="300" role="img" aria-label="${esc(sdName(K))} ${esc(c.id)}">
<rect width="900" height="300" rx="18" fill="#fff"/><rect x="1.5" y="1.5" width="897" height="297" rx="17" fill="none" stroke="#d8dee6" stroke-width="3"/>
<path d="M18 0h-0a18 18 0 0 0-18 18v264a18 18 0 0 0 18 18h12V0z" fill="${K.color}"/><rect x="30" y="0" width="6" height="300" fill="#e0a21b"/>
<g transform="translate(110 92)"><circle r="44" fill="${K.color}"/><circle r="40" fill="none" stroke="#e0a21b" stroke-width="1.5" stroke-dasharray="2 4"/><ellipse rx="30" ry="9" fill="none" stroke="#e0a21b" stroke-width="2" transform="rotate(-18)"/><circle r="11" fill="#fff"/><circle cx="27" cy="-8" r="3.5" fill="#e0a21b"/></g>
<text x="178" y="78" font-family="${JP}" font-size="26" font-weight="700" letter-spacing="2" fill="#e0a21b">SD認定</text>
<text x="178" y="116" font-family="${EN}" font-size="15" letter-spacing="2" fill="#5b6b7b">SATELLITE TO DECISION</text>
<text x="70" y="186" font-family="${JP}" font-size="${title.length > 12 ? 34 : 40}" font-weight="700" fill="#12314f">${esc(title)}</text>
<text x="70" y="224" font-family="${JP}" font-size="18" fill="#12314f">合格証番号 <tspan font-family="${EN}" font-weight="700">${esc(c.id)}</tspan>　${d.getFullYear()}年${d.getMonth() + 1}月取得</text>
<text x="70" y="262" font-family="${JP}" font-size="14" fill="#5b6b7b">Spacify合同会社の独自の認定（サテライトデータビジネス検定とは別のものです）</text>
${qr}
</svg>`;
}
function save(blob, name){ const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

({cert: pageCertHome, examapply: pageExamApply, exams: pageExams, certificate: pageCertificate}[PAGE] || (() => {}))();
})();
