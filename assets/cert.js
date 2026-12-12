// 独自資格（衛星データビジネス活用、衛星データ解析実技）の、学習ページと検定の画面。
// ・my/marketer/・my/analysis/（data-page="cert"）：講座の章の一覧と進み具合、検定の申し込みへの案内
// ・courses/<講座>/exam/（data-page="examapply"）：検定の申し込み（受験料は Stripe の一回払い。Edge Function "exam"）
// ・my/exams/（data-page="exams"）：申し込みの一覧、受験票、合格証
// ・certificate/（data-page="certificate"）：合格証の確認（番号を入れる）、合格証の表示と印刷、デジタルバッジ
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
    exam: "衛星データビジネス活用検定〔仮〕", course: "衛星データビジネス活用講座", short: "ビジネス活用", badgeLines: ["衛星データ", "ビジネス活用"],
    title: "衛星データビジネス活用〔仮〕", titleEn: "Satellite Data Business Application (provisional)",
    body: name => `あなたは衛星データビジネス活用検定〔仮〕に合格し、衛星データを買う前から使い始めるまでの判断を、自ら行う知識と力を有することを証します。`,
    bodyEn: name => `This is to certify that ${name} has passed the Satellite Data Business Application examination (provisional name), and has demonstrated the knowledge and ability to make sound decisions on acquiring and applying satellite data, from defining needs to procurement and internal approval.`,
    badge: "衛星データの基礎、市場と制度、分野別の使い方、調達と商流、社内説明（稟議・予算要求）とPoCの進め方について、民間と政府・自治体の両方の立場から判断できることを示します。",
    criteria: "選択式のオンライン試験で、合格基準を満たすこと",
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
    drill: ["ch12", "実務形式の総合演習（30問・45分）"], price: "月額1,980円"
  },
  analysis: {
    exam: "衛星データ解析実技検定 基礎級", course: "衛星データ解析エンジニア講座", short: "解析実技", badgeLines: ["衛星データ解析", "実技 基礎級"],
    title: "衛星データ解析実技検定 基礎級", titleEn: "Satellite Data Analysis Practical Certification, Basic Level",
    body: name => `あなたは衛星データ解析実技検定 基礎級に合格し、公開の衛星データを自ら探して読み込み、指数や変化を計算して、図と説明にまとめる知識と技能を有することを証します。`,
    bodyEn: name => `This is to certify that ${name} has passed the Satellite Data Analysis Practical Certification, Basic Level, and has demonstrated the knowledge and skills to search, load and analyze open satellite data, compute indices and changes, and report the results with maps and explanations.`,
    badge: "公開の衛星データの検索と選択、雲のマスク、植生などの指数、2時期の変化の抽出と面積の計算、図と説明文の作成を、Python のノートブックで行えることを示します。",
    criteria: "知識問題（4択）と、ノートブックを使う実技の試験で、合格基準を満たすこと",
    color: "#12314f", mark: "A"
  }
};
const ENTRY_STATUS = {pending: "お支払い待ち", paid: "申し込み済み（受験待ち）", taken: "受験済み（結果待ち）", passed: "合格", failed: "不合格", cancelled: "取り消し", refunded: "返金済み"};

async function call(action, body){
  const sb = await A().client();
  const {data, error} = await sb.functions.invoke("exam", {body: Object.assign({action}, body)});
  if (error) { let m = ""; try { const j = await error.context.json(); m = j.error + (j.message ? "：" + j.message : ""); } catch(e) {} throw new Error(m || error.message); }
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
      ${resume ? `<p style="margin:0 0 12px"><a class="btn gold" href="${ROOT}learn/${cid}/#${resume.id}">続きから：${esc(unitName(cid, resume))}</a></p>` : ""}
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
  try { rounds = (await rows("exam_rounds")).filter(r => r.cert === cid && r.status === "open"); } catch(e) {}
  await A().ready;
  const user = A().user;
  if (!rounds.length) { box.innerHTML = `<p>いま受け付けている回はありません。次の回の受付が始まるときに、学習ページのお知らせでお伝えします。</p>`; return; }
  if (!user) {
    box.innerHTML = `${rounds.map(r => roundInfo(r)).join("")}
      <p>お申し込みには、学習ページへのログイン（メールアドレスだけ。パスワードは使いません）が要ります。</p>
      <p><a class="btn gold" href="${ROOT}login/?next=${encodeURIComponent(location.pathname.slice(new URL(SITE).pathname.length))}">ログインして申し込む</a></p>`;
    return;
  }
  let mine = [];
  try { mine = await rows("exam_entries", "id,round_id,status,exam_no"); } catch(e) {}
  const r = rounds[0], cur = mine.find(x => x.round_id === r.id);
  if (cur && cur.status !== "pending") {
    box.innerHTML = roundInfo(r) + `<p class="ok-note">この回には、もうお申し込み済みです（受験番号 <b>${esc(cur.exam_no || "")}</b>）。</p>
      <p><a class="btn gold" href="${ROOT}my/exams/?ticket=${cur.id}">受験票を見る</a></p>`;
    return;
  }
  box.innerHTML = roundInfo(r) + `
    ${qs.get("cancel") ? `<p class="soon-note">お支払いは取り消されました。もう一度お申し込みいただけます。</p>` : ""}
    <form id="ex-form" class="form" style="margin-top:14px">
      <label>合格証に載せるお名前<span class="req">必須</span><input name="name" required maxlength="40" autocomplete="name" placeholder="例：衛星 太郎"></label>
      <label>英語の合格証に載せるお名前（ローマ字）<span class="req">必須</span><input name="name_en" required maxlength="60" pattern="[A-Za-z][A-Za-z .'\\-]*" autocomplete="name" placeholder="例：Taro Eisei"></label>
      <p style="font-size:13px;color:var(--muted);margin:0 0 10px">お名前は、受験票と合格証にそのまま載ります。受験は、試験の2日前にメールでお送りする受験コード（お一人ずつ）で、試験会場のページに入って受けます。</p>
      <p class="no-refund" style="margin:0 0 10px;padding:10px 12px;border:1px solid #e0a21b;border-radius:8px;background:#fff8e6;font-size:14px"><b>お申し込み後の返金はできません。</b>お支払いのあとは、ご都合による取り消し・受験しなかった場合も含めて、受験料はお返しできません（当社の都合で試験を中止した場合を除きます）。</p>
      <label class="check"><input type="checkbox" name="agree" required> <span>お申し込み後の返金はできないことを確かめ、<a href="#rules">受験の決まり</a>と<a href="${ROOT}terms/#exam" target="_blank" rel="noopener">利用規約</a>に同意します</span></label>
      <p style="margin:14px 0 0"><button class="btn gold" type="submit">受験料 ${yen(r.fee)}（税込）を支払って申し込む</button></p>
      <p id="ex-msg" style="font-size:13.5px;margin:8px 0 0"></p>
      <p style="font-size:12.5px;color:var(--muted);margin:8px 0 0">お支払いは Stripe の画面で行います（クレジットカード）。カードの番号は当方に届きません。</p>
    </form>`;
  $("#ex-form").onsubmit = async ev => {
    ev.preventDefault();
    const f = new FormData(ev.target), msg = $("#ex-msg"), btn = ev.target.querySelector("button");
    btn.disabled = true; msg.textContent = "お支払いの画面を用意しています…";
    try {
      const d = await call("checkout", {round: r.id, name: f.get("name"), name_en: f.get("name_en"), back: SITE + "my/exams/"});
      location.href = d.url;
    } catch(e) {
      btn.disabled = false;
      msg.style.color = "var(--ng)";
      msg.textContent = /already/.test(e.message) ? "この回には、もうお申し込み済みです。" : /retake/.test(e.message) ? "前に受けた日から30日のあいだは、次の回に申し込めません。" + e.message.replace(/^retake：?/, "") :  /name/.test(e.message) ? "お名前を確かめてください（英語のお名前はローマ字で）。" : "申し込みの画面を開けませんでした。少し時間をおいてお試しください。（" + e.message + "）";
    }
  };
}
function roundInfo(r){
  return `<dl class="kv"><dt>試験</dt><dd>${esc(r.title)}</dd><dt>受験料</dt><dd>${yen(r.fee)}（税込・一回払い）</dd><dt>受験期間</dt><dd>${esc(r.window_text)}</dd></dl>`;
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
  const ticket = qs.get("ticket") || (qs.get("paid") ? qs.get("entry") : "");
  const t = ticket && list.find(x => x.id === ticket && x.exam_no);
  if (t) return renderTicket(box, t, R(t.round_id));
  const paidNote = qs.get("paid") ? `<p class="ok-note">お申し込みありがとうございます。お支払いを確かめています。受験番号が出ないときは、少し待ってから開き直してください。</p>` : "";
  // 確定した結果（合否と、分野ごとの理解の目安 A〜C）。点数と問題ごとの正誤は出さない
  const levels = {}, results = {};
  await Promise.all(list.filter(x => x.decided_at).map(async x => { try { const {data} = await (await A().client()).rpc("exam_my_result", {p_entry: x.id}); if (data && data.levels) { levels[x.id] = data.levels; results[x.id] = data; } } catch(e) {} }));
  const fname = (x, k) => { const f = ((CERTS[x.cert] || {}).fields || {})[k]; return f ? `分野${esc(k)}（${esc(f[0])}）` : `分野${esc(k)}`; };
  const lv = x => levels[x.id] ? `<br><span style="font-size:13px">分野ごとの理解の目安：${Object.keys(levels[x.id]).sort().map(k => `${fname(x, k)} ${esc(levels[x.id][k])}`).join("　")}（A＝よく理解している、B＝おおむね理解している、C＝見直しが必要）</span>` : "";
  // 不合格だった回のうち、いちばん新しいものについて、学び直す章と、次に申し込める回を出す
  const lastFail = list.filter(x => x.status === "failed" && results[x.id]).sort((a, b) => String(b.decided_at).localeCompare(String(a.decided_at)))[0];
  let member = false;
  if (lastFail) { try { const {data} = await (await A().client()).rpc("is_member_of", {p_course: lastFail.cert}); member = !!data; } catch(e) {} }
  const study = lastFail ? studyPanel(lastFail, results[lastFail.id], rounds, member) : "";
  box.innerHTML = paidNote + study + `<section class="panel"><h2>検定の申し込み</h2>
    ${list.length ? `<table class="plan-terms"><tbody>${list.map(x => `<tr><th>${esc(R(x.round_id).title || x.round_id)}</th>
      <td>${esc(ENTRY_STATUS[x.status] || x.status)}${x.exam_no ? `　受験番号 <b>${esc(x.exam_no)}</b>` : ""}${lv(x)}
      ${x.exam_no ? `<br><a href="?ticket=${x.id}">受験票を見る・印刷する</a>${canTake(x, R(x.round_id)) ? ` <a class="btn gold small" href="${ROOT}exam/room/">試験会場へ（受験コードを入れる）</a>` : ""}` : x.status === "pending" ? `<br><a href="${ROOT}courses/${x.cert}/exam/">お支払いに進む</a>` : ""}</td></tr>`).join("")}</tbody></table>`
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
  const learn = ch => `${ROOT}learn/${x.cert}/#${ch}`;
  const chLink = ([ch, t, free]) => `<a href="${learn(ch)}">第${Number(ch.slice(2))}章 ${esc(t)}</a>${free ? "（無料）" : ""}`;
  const rows = F ? weak.map(k => `<li><b>${esc(lv[k] === "C" ? "まず見直す" : "余裕があれば")}</b>　分野${esc(k)}（${esc(F[k] ? F[k][0] : "")}）：${F[k] ? F[k][1].map(chLink).join("、") : ""}</li>`).join("") : "";
  return `<section class="panel"><h2>次の回に向けて</h2>
    <p style="margin:0 0 8px">前回の結果から、講座で学び直すとよい章です。各章の終わりの実務演習と章末問題は、本番と同じ形の問題です。</p>
    ${rows ? `<ul style="margin:0 0 8px;padding-left:1.2em">${rows}</ul>` : ""}
    ${K.drill ? `<p style="margin:0 0 8px">仕上げに、<a href="${learn(K.drill[0])}">第${Number(K.drill[0].slice(2))}章 ${esc(K.drill[1])}</a>で、本番と同じ形で時間を計って解いてみてください。</p>` : ""}
    ${member ? "" : `<p style="margin:0 0 8px;font-size:14px">第1章はだれでも無料で読めます。第2章からは${esc(K.course || "講座")}の会員プラン（${esc(K.price || "")}・税込）で読めます。<a href="${ROOT}my/plan/?course=${esc(x.cert)}">会員プランを見る</a></p>`}
    <p style="margin:0;font-size:14px">${after ? `次は、${day(after)}より後に始まる回に申し込めます（前に受けた日から30日あけます）。` : ""}${next ? `受付中の回：<a href="${ROOT}courses/${esc(x.cert)}/exam/">${esc(next.title || "次の回")}</a>` : "次の回の受付が始まったら、メールでお知らせします。"}</p></section>`;
}
// 受験期間の中で、支払い済み（受験の途中も含む）なら「受験する」を出す。受けられるかの最後の判断はサーバー（exam_start）
function canTake(x, r){
  const now = Date.now();
  return x.status === "paid" && r.starts_at && r.ends_at && r.minutes && now >= Date.parse(r.starts_at) && now <= Date.parse(r.ends_at);
}
function renderTicket(box, t, r){
  const K = CERTS[t.cert] || {};
  box.innerHTML = `<div class="ticket" id="ticket">
    <p class="t-eyebrow">受験票</p><h2>${esc(r.title || K.exam)}</h2>
    <dl class="kv"><dt>受験番号</dt><dd class="t-no">${esc(t.exam_no)}</dd><dt>お名前</dt><dd>${esc(t.name)}（${esc(t.name_en)}）</dd>
      <dt>受験期間</dt><dd>${esc(r.window_text || "決まりしだいお知らせします")}</dd><dt>受け方</dt><dd>オンライン受験（自宅や職場から）。決めた日時に一斉に受けます。日時は決まりしだいお知らせします</dd>
      <dt>当日に用意するもの</dt><dd>パソコンかスマートフォンと、安定したインターネット。試験の2日前にメールで届く受験コード</dd>
      <dt>受験料</dt><dd>${t.amount ? yen(t.amount) + "（お支払い済み）" : "お支払い済み"}　${t.paid_at ? day(t.paid_at) : ""}</dd></dl>
    <p class="t-note">この受験票は、受験のときに受験番号を確かめるために使います。印刷するか、画面を保存しておいてください。運営：Spacify合同会社</p></div>
    <p class="no-print" style="margin-top:14px"><button class="btn gold" type="button" onclick="print()">印刷する</button> <a class="btn line" href="${ROOT}my/exams/">申し込みの一覧へ</a></p>`;
}

// ---------------------------------------------------------------- 合格証の確認と表示（certificate/）
async function pageCertificate(){
  const box = $("#certificate"); if (!box) return;
  const id = (new URLSearchParams(location.search).get("id") || "").trim();
  if (!id) return verifyForm(box, "");
  box.innerHTML = `<p style="color:var(--muted)">確かめています…</p>`;
  let c = null;
  try { const sb = await A().client(); const {data} = await sb.rpc("verify_certificate", {p_id: id}); c = data && data[0]; } catch(e) {}
  if (!c) return verifyForm(box, `合格証の番号「${esc(id)}」は見つかりませんでした。番号を確かめてください。`);
  const K = CERTS[c.cert] || CERTS.marketer;
  const url = SITE + "certificate/?id=" + encodeURIComponent(c.id);
  const d = new Date(c.issued_on);
  const li = "https://www.linkedin.com/profile/add?" + new URLSearchParams({startTask: "CERTIFICATION_NAME", name: c.title, organizationName: "Spacify合同会社", issueYear: String(d.getFullYear()), issueMonth: String(d.getMonth() + 1), certUrl: url, certId: c.id});
  const share = `${c.title}に合格しました。 #衛星データ #宇宙ビジネス`;
  box.innerHTML = `${c.revoked ? `<p class="soon-note" style="border-color:var(--red)">この合格証は取り消されています。</p>` : `<p class="ok-note no-print">この合格証は、Spacify合同会社が発行した本物です（${day(c.issued_on)} 発行）。</p>`}
    <div class="cert-tabs no-print" role="tablist"><button type="button" data-lang="ja" aria-selected="true">日本語</button><button type="button" data-lang="en" aria-selected="false">English</button></div>
    <div class="certsheet" id="sheet-ja">${sheetJa(c, K, url)}</div>
    <div class="certsheet" id="sheet-en" hidden>${sheetEn(c, K, url)}</div>
    <div class="cert-badge-row no-print"><div class="cert-badge" id="badge">${badgeSVG(c, K)}</div>
      <div><h3 style="margin:0 0 6px">デジタルバッジ</h3><p style="margin:0 0 6px;font-size:14px">${esc(K.badge)}</p>
      <p style="margin:0 0 10px;font-size:13px;color:var(--muted)">取得の条件：${esc(K.criteria)}。有効期限はありません。確認のページ：<a href="${url}">${esc(url)}</a></p>
      <p style="margin:0;display:flex;gap:8px;flex-wrap:wrap"><button class="btn gold small" type="button" id="b-png">バッジの画像（PNG）</button><button class="btn line small" type="button" id="b-svg">バッジの画像（SVG）</button>
      <a class="btn line small" href="${li}" target="_blank" rel="noopener">LinkedIn に資格を追加</a>
      <a class="btn line small" href="https://x.com/intent/post?${new URLSearchParams({text: share, url})}" target="_blank" rel="noopener">X で共有</a>
      <button class="btn line small" type="button" onclick="print()">合格証を印刷する（PDF に保存）</button></p></div></div>`;
  box.querySelectorAll("[data-lang]").forEach(b => b.onclick = () => {
    box.querySelectorAll("[data-lang]").forEach(x => x.setAttribute("aria-selected", String(x === b)));
    $("#sheet-ja").hidden = b.dataset.lang !== "ja"; $("#sheet-en").hidden = b.dataset.lang !== "en";
  });
  const svg = badgeSVG(c, K);
  $("#b-svg").onclick = () => save(new Blob([svg], {type: "image/svg+xml"}), `badge-${c.id}.svg`);
  $("#b-png").onclick = () => { const img = new Image(); img.onload = () => { const cv = document.createElement("canvas"); cv.width = cv.height = 1000; const g = cv.getContext("2d"); g.drawImage(img, 0, 0, 1000, 1000); cv.toBlob(b => save(b, `badge-${c.id}.png`)); };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); };
  document.title = `${c.title} 合格証（${c.id}）｜Satellite to Decision`;
}
function verifyForm(box, err){
  box.innerHTML = `<section class="panel" style="max-width:560px"><h2>合格証の確認</h2>
    <p style="font-size:14px">合格証に書かれた番号（例：SDM-2027-00001）を入れると、Spacify合同会社が発行した本物かを確かめられます。</p>
    ${err ? `<p class="soon-note" style="border-color:var(--red)">${err}</p>` : ""}
    <form class="form" method="get"><label>合格証の番号<input name="id" required maxlength="30" placeholder="SDM-2027-00001"></label>
    <p style="margin:10px 0 0"><button class="btn gold" type="submit">確かめる</button></p></form></section>`;
}
function sheetJa(c, K, url){
  return `<p class="cs-kind">合格証</p><p class="cs-name">${esc(c.name)} 殿</p>
    <p class="cs-body">${esc(K.body(c.name))}</p>
    <p class="cs-title">${esc(c.title)}</p>
    <dl class="cs-meta"><dt>合格日</dt><dd>${day(c.issued_on)}</dd><dt>合格証の番号</dt><dd>${esc(c.id)}</dd><dt>確認のページ</dt><dd>${esc(url)}</dd></dl>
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
// デジタルバッジ（丸い記章）。外から書体を読み込まないので、端末の書体で描く
function badgeSVG(c, K){
  const y = new Date(c.issued_on).getFullYear();
  const lines = K.badgeLines || K.title.replace("〔仮〕", "").match(/.{1,9}/g) || [K.title];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400" role="img" aria-label="${esc(c.title)} デジタルバッジ">
<defs><path id="arc" d="M60,200 a140,140 0 1,1 280,0"/></defs>
<circle cx="200" cy="200" r="196" fill="#e0a21b"/><circle cx="200" cy="200" r="184" fill="${K.color}"/>
<circle cx="200" cy="200" r="150" fill="none" stroke="#e0a21b" stroke-width="2" stroke-dasharray="3 7"/>
<text font-family="Helvetica Neue,Arial,sans-serif" font-size="17" font-weight="700" letter-spacing="5" fill="#fff"><textPath href="#arc" startOffset="50%" text-anchor="middle">CERTIFIED · SPACIFY</textPath></text>
<g transform="translate(200 128)"><ellipse rx="54" ry="15" fill="none" stroke="#e0a21b" stroke-width="2.5" transform="rotate(-18)"/><circle r="22" fill="#fff"/><circle cx="49" cy="-14" r="6" fill="#e0a21b"/></g>
${lines.map((l, i) => `<text x="200" y="${200 + i * 30 - (lines.length - 1) * 8}" font-family="Hiragino Sans,Hiragino Kaku Gothic ProN,Meiryo,sans-serif" font-size="25" font-weight="700" fill="#fff" text-anchor="middle">${esc(l)}</text>`).join("")}
<text x="200" y="${270 + lines.length * 6}" font-family="Helvetica Neue,Arial,sans-serif" font-size="15" fill="#cfe0f0" text-anchor="middle">${esc(c.id)}</text>
<text x="200" y="${300 + lines.length * 6}" font-family="Helvetica Neue,Arial,sans-serif" font-size="22" font-weight="700" fill="#e0a21b" text-anchor="middle">${y}</text>
</svg>`;
}
function save(blob, name){ const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

({cert: pageCertHome, examapply: pageExamApply, exams: pageExams, certificate: pageCertificate}[PAGE] || (() => {}))();
})();
