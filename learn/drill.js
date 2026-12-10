// 弱点診断（詳細版）と暗記カード。検定対策講座の日本語の学習画面（learn/）だけで使う。
// ・#diag  … 弱点診断（詳細版）。10問力試しの10問と、用語集から章ごとに出す問題で、章ごとの弱点と次に読む章・ステップを出す。だれでも無料
// ・#cards … 暗記カード。用語集のキーワードを、覚えた度合いに合わせて出し直す。ログインした登録者だけ（会員でなくてよい）
// 記録は S2D.store の sdb-diag-v1 と sdb-cards-v1（sdb- で始まるので、ログインしている人はほかの端末とも同じになる）
(function(){
const D = window.SDB; if (!D) return;
const {$, esc, KEYS, load, store, ROOT, HOME, chName} = D;
// 暗記カードと診断に使う言葉：用語集から、だれでも分かる一般的な言葉を除き、第1章の本文に出る専門の言葉を足す（2026-12-10 佐藤さんの指示）
// 足す言葉の説明は、第1章の本文に書いてあることだけ。本文を直したら、ここも合わせる
const DRILL_SKIP = new Set(["各国宇宙機関", "国際協力", "防衛", "官民連携", "打ち上げコスト"]);
const DRILL_EXTRA = [
  {term:"COPUOS", ch:"ch01", step:"s3", extra:true, summary:"国連宇宙空間平和利用委員会。1959年の国連総会の決議で常設の委員会になり、ここでの議論から宇宙条約などの条約が生まれた。"},
  {term:"リモートセンシング原則（国連決議41/65）", ch:"ch01", step:"s3", extra:true, summary:"国連総会が採択した、宇宙からの地球のリモートセンシングの原則。観測された国は自国のデータを差別なく妥当な費用で手に入れられ、災害の情報はできるだけ早く渡すことを求める。"},
  {term:"ISS政府間協定", ch:"ch01", step:"s3", extra:true, summary:"1998年に15か国の政府が署名した、ISSの設計・開発・運用・利用の枠組み。裁判の管轄や知的財産も扱い、全体の取りまとめは米国。"},
  {term:"JAXA", ch:"ch01", step:"s1", extra:true, summary:"宇宙航空研究開発機構。2003年10月にISAS（宇宙科学研究所）、NAL（航空宇宙技術研究所）、NASDA（宇宙開発事業団）の3機関が統合して発足した。"},
  {term:"ランドサット", ch:"ch01", step:"s4", extra:true, summary:"1972年の1号（ERTS-1）から続く米国の陸域観測の計画。1980年代の民営化で値段が上がり、2008年に全アーカイブを無償で配る方針になった。"},
  {term:"コペルニクス計画", ch:"ch01", step:"s4", extra:true, summary:"欧州の地球観測の計画。センチネル衛星のデータを、2013年に示した方針で誰でも無償で使える。最初の衛星は2014年のセンチネル1A。"},
  {term:"国際災害チャータ", ch:"ch01", step:"s4", extra:true, summary:"大きな災害のとき、各国の認定された防災機関などの要請を受けて、加盟する宇宙機関が観測データを無償で出し合う枠組み。2000年に始まり、JAXAは2005年に加盟。"},
  {term:"センチネルアジア", ch:"ch01", step:"s4", extra:true, summary:"2006年にAPRSAFの取り組みとして発足。被災国の防災機関の要請で、アジア太平洋の参加機関が被災地を撮り、被害を推定した図などを共有する。事務局はJAXA。"},
  {term:"COTS", ch:"ch01", step:"s5", extra:true, summary:"NASAがISSへ物資を運ぶ機体の民間開発を支えた仕組み。細かな要求を決めずに目標を示し、決めた節目を達成するたびに決まった額を払った。"},
  {term:"J-SPARC", ch:"ch01", step:"s6", extra:true, summary:"宇宙イノベーションパートナーシップ。JAXAが2018年に始めた、企業と一緒に事業化をめざして技術開発と実証を進めるプログラム。"},
  {term:"宇宙戦略基金", ch:"ch01", step:"s6", extra:true, summary:"JAXAに置いた基金から、民間企業やスタートアップ、大学などの技術開発・実証・商業化を最大10年間支える制度。政府は総額1兆円規模の支援をめざす。"},
  {term:"キューブサット", ch:"ch01", step:"s7", extra:true, summary:"10cm角の立方体を1単位（1U）とする決まった形の衛星。1999年に米国の2つの大学が考えた。NASAはナノ衛星の一種とする。"}
];
// 読み方の補足：カードの言葉か説明にこの言葉があれば、裏に「読み方」を出す（音声解説の読みと同じ。2026-12-10 佐藤さんの指定）
// 音声の読み替えは scripts/audio_readings.yaml。読みを足すときは両方に足す
const READINGS = [
  ["APRSAF", "エイピーアールエスエーエフ"], ["ESA", "イーサ"], ["ALOS", "エイロス"], ["L-4S", "ラムダよんエス"],
  ["型式認定", "かたしきにんてい"], ["22形態", "にーにーけいたい"],
];
const yomi = g => READINGS.filter(([w]) => new RegExp(`(^|[^A-Za-z])${w.replace(/[-]/g, "\\-")}(?![A-Za-z])`).test(`${g.term} ${g.summary}`));
const G = () => (window.GLOSSARY || []).filter(g => !DRILL_SKIP.has(g.term)).concat(DRILL_EXTRA);
const gLink = g => g.extra ? `#${g.ch}/${g.step}` : `#glossary/${encodeURIComponent(g.term)}`;
const CHS = () => COURSE.chapters.filter(c => c.kind !== "exam");
const chOf = id => COURSE.chapters.find(c => c.id === id) || {};
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
// 左上の題名（暗記カード・弱点診断）を押すと、その道具のトップへ戻る。同じ #cards のままでも戻れるよう、hashchange に頼らず直接描く
const crumb = (t, home) => { $("#crumb").innerHTML = `<a href="${HOME}">${esc(COURSE.title)}</a>${home ? `<a href="${home[0]}" id="crumb-tool"><b>${esc(t)}</b></a>` : `<b>${esc(t)}</b>`}`; document.title = `${t}｜${COURSE.title}`;
  const a = $("#crumb-tool"); if (a) a.onclick = e => { e.preventDefault(); history.replaceState(null, "", home[0]); home[1](); }; };
const toCardsTop = () => { cs = null; history.replaceState(null, "", "#cards"); renderCards("#cards"); };
const toDiagTop = () => { dg = null; history.replaceState(null, "", "#diag"); renderDiag(); };
const top = () => window.scrollTo(0, 0);
// 用語集の説明から、その言葉そのもの（と括弧の中の略語）を伏せる。答えが問題文に出ないように
function mask(g){
  const parts = [g.term, g.term.replace(/\(.*?\)|（.*?）/g, "")];
  (g.term.match(/[(（](.*?)[)）]/) || []).slice(1).forEach(x => parts.push(x));
  return parts.filter(x => x && x.length >= 2).sort((a, b) => b.length - a.length).reduce((s, x) => s.split(x).join("〔　〕"), g.summary);
}

// =============================================================== 弱点診断（詳細版）
const DIAG_KEY = "sdb-diag-v1";
const PER_CH = 2;   // 用語集から1章あたり何問出すか
let dg = null;

// 問題をつくる：10問力試し（科目の基本）＋ 各章の用語集から PER_CH 語（説明を読んで言葉を選ぶ4択）
function buildDiag(){
  const quizAnswers = new Set((window.QUIZ || []).map(q => (q.choices.find(c => c.ok) || {}).t));
  const qs = (window.QUIZ || []).map(q => ({ch: q.ch, subject: q.subject, q: q.q, choices: q.choices.map(c => ({t: c.t, ok: !!c.ok}))}));
  CHS().forEach(c => {
    const pool = shuffle(G().filter(g => g.ch === c.id && !quizAnswers.has(g.term))).slice(0, PER_CH);
    pool.forEach(g => {
      const same = shuffle(G().filter(x => x.term !== g.term && chOf(x.ch).subject === c.subject));
      const other = shuffle(G().filter(x => x.term !== g.term && chOf(x.ch).subject !== c.subject));
      const wrong = same.concat(other).slice(0, 3);
      qs.push({ch: c.id, subject: c.subject, term: g.term, step: g.step, q: `次の説明に当てはまる言葉はどれですか。<span class="dg-def">${esc(mask(g))}</span>`, html: true,
        choices: shuffle([{t: g.term, ok: true}].concat(wrong.map(x => ({t: x.term}))))});
    });
  });
  const no = id => chOf(id).no || 0;
  return qs.map((q, i) => ({...q, i})).sort((a, b) => no(a.ch) - no(b.ch) || (a.term ? 1 : 0) - (b.term ? 1 : 0) || a.i - b.i);
}

function renderDiag(){
  crumb("弱点診断（詳細版）", ["#diag", toDiagTop]);
  const rec = load(DIAG_KEY, null), last = rec && rec.last;
  const quizAnswers = new Set((window.QUIZ || []).map(q => (q.choices.find(c => c.ok) || {}).t));
  const n = (window.QUIZ || []).length + CHS().reduce((a, c) => a + Math.min(PER_CH, G().filter(g => g.ch === c.id && !quizAnswers.has(g.term)).length), 0);
  $("#view").innerHTML = `<div class="eyebrow">DIAGNOSIS</div><h1>弱点診断（詳細版）</h1>
    <div class="dg-hero">
      <ul class="dg-feat"><li><b>約${Math.round(n / 3)}分</b><span>${n}問前後・タップするだけ</span></li><li><b>11章</b><span>章ごとに弱いところを出します</span></li><li><b>次の一歩</b><span>読む章とステップを順番に</span></li></ul>
      <p>10問力試しの10問に、11章それぞれの用語の問題を足しました。分からない問題は「分からない」を押せば、当てずっぽうより正しく弱点が出ます。途中でやめても、そこまでの結果を出せます。</p>
      <div class="actions"><button class="btn warm big" id="dg-go">${last ? "もう一度診断する" : "診断を始める"}</button>${last ? `<button class="btn ghost" id="dg-last">前回の結果を見る</button>` : ""}</div>
    </div>
    ${last ? `<p class="note">前回：${last.n} / ${last.total} 問正解（${esc(last.at.slice(0, 10))}）</p>` : ""}
    <div class="prose"><p class="dg-small">診断は、どこから学ぶかを決めるための目安です。本番の点数を予測するものではありません。結果はこのブラウザの中に保存され（ログインしている方は、ほかの端末とも同じになります）、どこにも送りません。問題は毎回、用語集から選び直します。</p></div>`;
  $("#dg-go").onclick = () => { dg = {qs: buildDiag(), at: 0, picks: {}}; diagQ(); };
  if (last) $("#dg-last").onclick = () => diagResult(last, rec.prev);
  top();
}

function diagQ(){
  const q = dg.qs[dg.at], T = dg.qs.length, c = chOf(q.ch);
  const done = Object.keys(dg.picks).length;
  $("#view").innerHTML = `<div class="dg-bar" aria-hidden="true"><i style="width:${Math.round(dg.at / T * 100)}%"></i></div>
    <div class="eyebrow">QUESTION ${dg.at + 1} / ${T}</div>
    <div class="q"><div class="q-head">${chName(c.no)}　${esc(c.title || "")}</div><p class="q-text">${q.html ? q.q : esc(q.q)}</p>
    <div class="choices">${q.choices.map((x, k) => `<button class="ch" data-k="${k}"><span class="k">${KEYS[k]}</span><span>${esc(x.t)}</span></button>`).join("")}
    <button class="ch dg-unk" data-k="-1"><span class="k">？</span><span>分からない</span></button></div></div>
    <div class="actions dg-foot">${dg.at ? `<button class="btn ghost" id="dg-back">← 1つ戻る</button>` : ""}${done >= 10 ? `<button class="btn ghost" id="dg-stop">ここまでで結果を見る</button>` : ""}</div>`;
  document.querySelectorAll("#view .ch").forEach(b => b.onclick = () => {
    dg.picks[dg.at] = +b.dataset.k; dg.at++;
    if (dg.at < T) { diagQ(); window.scrollTo({top: 0, behavior: "smooth"}); } else finishDiag();
  });
  const back = $("#dg-back"); if (back) back.onclick = () => { dg.at--; diagQ(); };
  const stop = $("#dg-stop"); if (stop) stop.onclick = finishDiag;
}

function finishDiag(){
  const rows = dg.qs.map((q, i) => ({q, a: dg.picks[i]})).filter(r => r.a !== undefined).map(r => ({...r, ok: r.a >= 0 && !!r.q.choices[r.a].ok, unk: r.a < 0}));
  const by = {};
  rows.forEach(r => { const b = by[r.q.ch] = by[r.q.ch] || [0, 0]; b[1]++; if (r.ok) b[0]++; });
  const res = {at: new Date().toISOString(), n: rows.filter(r => r.ok).length, total: rows.length, unk: rows.filter(r => r.unk).length, by,
    miss: rows.filter(r => !r.ok && r.q.term).map(r => r.q.term),
    // 間違えた問題（次に読むステップを出すため。用語の問題は用語集のステップ、力試しの問題は章の最初）
    wrong: rows.filter(r => !r.ok).map(r => ({ch: r.q.ch, step: r.q.step || null, term: r.q.term || null, q: r.q.term ? null : r.q.q,
      ans: (r.q.choices.find(c => c.ok) || {}).t, pick: r.a >= 0 ? r.q.choices[r.a].t : null}))};
  const rec = load(DIAG_KEY, null) || {};
  const prev = rec.last || null;
  store(DIAG_KEY, {last: res, prev, hist: [{at: res.at, n: res.n, total: res.total}].concat(rec.hist || []).slice(0, 10)});
  dg = null;
  diagResult(res, prev);
}

const level = r => r == null ? "na" : r < 0.5 ? "weak" : r < 0.8 ? "mid" : "good";
const LV = {weak: "弱点", mid: "もう一歩", good: "得意", na: "未出題"};
function diagResult(res, prev){
  crumb("弱点診断の結果", ["#diag", toDiagTop]);
  const rate = id => res.by[id] ? res.by[id][0] / res.by[id][1] : null;
  const prate = id => prev && prev.by && prev.by[id] ? prev.by[id][0] / prev.by[id][1] : null;
  const chs = CHS();
  // 次に読む章：正答率の低い順（同じなら章の順）。8割未満の章を3つまで
  const order = chs.filter(c => rate(c.id) != null && rate(c.id) < 0.8).sort((a, b) => rate(a.id) - rate(b.id) || res.by[b.id][1] - res.by[a.id][1] || a.no - b.no).slice(0, 3);
  const firstStep = c => { const w = res.wrong.find(x => x.ch === c.id && x.step); return w ? `#${c.id}/${w.step}` : `#${c.id}`; };
  const stepTitle = c => { const w = res.wrong.find(x => x.ch === c.id && x.step); const sec = w && c.sections && c.sections[+w.step.slice(1) - 1]; return sec ? `ステップ${w.step.slice(1)}「${esc(sec)}」から` : "最初のステップから"; };
  const bySj = COURSE.subjects.map(sj => { const ids = chs.filter(c => c.subject === sj.no).map(c => c.id); const t = ids.reduce((a, id) => a + (res.by[id] ? res.by[id][1] : 0), 0), n = ids.reduce((a, id) => a + (res.by[id] ? res.by[id][0] : 0), 0); return {sj, n, t}; }).filter(x => x.t);
  const arrow = c => { const a = rate(c.id), b = prate(c.id); if (a == null || b == null) return ""; const d = Math.round((a - b) * 100); return d > 0 ? `<em class="up">↑${d}</em>` : d < 0 ? `<em class="down">↓${-d}</em>` : `<em>±0</em>`; };
  const missWords = [...new Set(res.miss)];
  const qWrong = res.wrong.filter(x => x.q);
  const pct = Math.round(res.n / Math.max(1, res.total) * 100);
  $("#view").innerHTML = `<div class="eyebrow">RESULT</div><h1>${res.n} / ${res.total} 問 正解<span class="dg-pct">${pct}%</span></h1>
    <p class="note">${esc(res.at.slice(0, 10))}${res.unk ? `　「分からない」${res.unk}問` : ""}${prev ? `　前回 ${prev.n} / ${prev.total} 問（${esc(prev.at.slice(0, 10))}）` : ""}</p>
    <section class="dg-sec"><h2>次に読む順番</h2>
    ${order.length ? `<ol class="dg-order">${order.map((c, i) => `<li><span class="dg-rank">${i + 1}</span><div><b>${chName(c.no)}　${esc(c.title)}</b><span>${stepTitle(c)}・診断 ${res.by[c.id][0]} / ${res.by[c.id][1]} 問${c.paid ? "・会員プラン" : "・無料"}</span></div><a class="btn ${i ? "ghost" : "warm"}" href="${firstStep(c)}">読む</a></li>`).join("")}</ol>`
      : `<p>どの章も8割以上できています。章末テストと模擬試験で、細かいところまで確かめましょう。</p><div class="actions"><a class="btn warm" href="#exam">模擬試験へ</a><a class="btn ghost" href="${ROOT}my/course/#test">章末テストの一覧</a></div>`}
    </section>
    <section class="dg-sec"><h2>章ごとの結果</h2>
    <ul class="dg-map">${chs.map(c => { const r = rate(c.id), lv = level(r); return `<li class="${lv}"><a href="${r == null ? "#" + c.id : firstStep(c)}"><span class="dg-no">${c.no}</span><span class="dg-t">${esc(c.title)}</span><span class="dg-meter"><i style="width:${r == null ? 0 : Math.round(r * 100)}%"></i></span><span class="dg-lv">${LV[lv]}${r == null ? "" : `　${res.by[c.id][0]}/${res.by[c.id][1]}`}${arrow(c)}</span></a></li>`; }).join("")}</ul>
    <p class="dg-small">弱点＝5割未満、もう一歩＝8割未満、得意＝8割以上。1章あたり2〜3問なので、目安として見てください。${prev ? "↑↓は前回との差（ポイント）です。" : ""}</p></section>
    <section class="dg-sec"><h2>科目ごと</h2><table class="qz-tbl"><thead><tr><th>科目</th><th>正解</th></tr></thead><tbody>${bySj.map(x => `<tr><td>科目${x.sj.no}　${esc(x.sj.title)}</td><td>${x.n} / ${x.t}</td></tr>`).join("")}</tbody></table></section>
    ${missWords.length ? `<section class="dg-sec"><h2>覚え直す言葉（${missWords.length}語）</h2><ul class="dg-words">${missWords.map(t => { const g = G().find(x => x.term === t) || {}; return `<li><a href="${gLink(g)}"><b>${esc(t)}</b></a><span>${esc(g.summary || "")}</span></li>`; }).join("")}</ul>
      <div class="dg-next"><b>この${missWords.length}語を、暗記カードで覚え直す</b><span>間違えた言葉だけを束にして出します。覚えた度合いに合わせて、忘れかけたころにもう一度出ます（無料の登録で使えます）。</span><a class="btn warm" href="#cards/miss">暗記カードで覚える</a></div></section>` : ""}
    ${qWrong.length ? `<section class="dg-sec"><h2>間違えた基本問題</h2><ol class="rev">${qWrong.map(x => `<li><span class="mk ng">✕</span>${esc(x.q)}<p class="dg-small">正解：${esc(x.ans || "")}${x.pick ? `　あなたの答え：${esc(x.pick)}` : "　（分からない）"}　<a href="#${x.ch}">${chName(chOf(x.ch).no)}で学ぶ →</a></p></li>`).join("")}</ol></section>` : ""}
    <div class="actions"><button class="btn ghost" id="dg-again">もう一度診断する</button><a class="btn ghost" href="#quiz">10問力試し</a><a class="btn" href="${HOME}">マイページへ</a></div>`;
  $("#view").insertAdjacentHTML("beforeend", D.shareLine(`サテライトデータビジネス検定の弱点診断、${res.n}/${res.total}問でした。11章のどこが弱いか無料で分かります`) + D.fbLine("弱点診断の結果"));
  $("#dg-again").onclick = () => { dg = {qs: buildDiag(), at: 0, picks: {}}; diagQ(); };
  top();
}

// =============================================================== 暗記カード（ログインした登録者だけ）
const CARD_KEY = "sdb-cards-v1";
const BOX_DAYS = [0, 1, 3, 7, 14, 30];   // 箱の番号ごとに、次に出すまでの日数（まだ＝箱0、あいまい＝箱1、覚えた＝箱2以上）
const ROUND = 20;                         // 1回に出す枚数
let cs = null;
// ログインしなくても使える束（note などで紹介する無料の範囲。無料の第1〜2章と同じ科目1・2）。ほかの束は無料登録で使える
const FREE_DECKS = ["s1", "s2"];
let guest = false;
const cdb = () => Object.assign({c: {}, dir: "t2d"}, load(CARD_KEY, {}) || {});
const saveC = d => store(CARD_KEY, d);
const known = r => r && r.b >= 2;
const nextBox = r => Math.min(5, Math.max(2, (r ? r.b : 0) + 1));

function renderCards(hash){
  crumb("暗記カード", ["#cards", toCardsTop]);
  const A = window.S2D && S2D.auth;
  $("#view").innerHTML = `<div class="eyebrow">FLASHCARDS</div><h1>暗記カード</h1><p class="note">確かめています…</p>`;
  const go = u => { guest = !u; cardsHome((hash.match(/^#cards\/(\w+)/) || [])[1]); };
  if (!A || !A.ready) return go(null);
  A.ready.then(go, () => go(null));
  top();
}

function cardsGate(deckId){
  const next = encodeURIComponent("learn/#cards" + (deckId ? "/" + deckId : ""));
  const sample = shuffle(G()).slice(0, 3);
  $("#view").innerHTML = `<div class="eyebrow">FLASHCARDS</div><h1>暗記カード</h1>
    <div class="lock-box"><p class="lock-title"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>暗記カードは、登録した方が使えます（無料）</p>
      <p>シラバスのキーワード${G().length}語を、表に言葉・裏に一言の説明のカードにしました。「覚えた」「まだ」を押すと、忘れかけたころにもう一度出ます。弱点診断で間違えた言葉だけを束にすることもできます。</p>
      <p>登録はメールアドレスだけ（パスワードは要りません）。会員プランに入らなくても使えます。登録すると、学習の記録がほかの端末とも同じになります。</p>
      <div class="actions"><a class="btn warm" href="${ROOT}login/?next=${next}">無料で登録・ログインする</a><button class="btn ghost" id="cd-back">登録なしで使える束へ戻る</button></div></div>
    <div class="cd-sample" aria-label="カードの例">${sample.map(g => `<div class="cd-mini"><b>${esc(g.term)}</b><span>${esc(g.summary)}</span></div>`).join("")}</div>`;
  $("#cd-back").onclick = toCardsTop;
  top();
}

// 束（デッキ）：すべて／今日の復習／まだ覚えていない／診断で間違えた言葉／科目ごと
function decks(d){
  const all = G(), t = today();
  const diag = load(DIAG_KEY, null), miss = new Set(diag && diag.last ? diag.last.miss : []);
  const L = [
    {id: "due", t: "今日の復習", d: "前に見て、今日が出し直しの日のカード", list: all.filter(g => d.c[g.term] && d.c[g.term].due <= t)},
    {id: "new", t: "まだ覚えていない言葉", d: "初めての言葉と、まだ覚えていない言葉", list: all.filter(g => !known(d.c[g.term]))},
    {id: "miss", t: "診断で間違えた言葉", d: diag ? "弱点診断（詳細版）の前回の結果から" : "弱点診断を受けると、ここに束ができます", list: all.filter(g => miss.has(g.term))},
    {id: "all", t: "すべての言葉", d: `シラバスのキーワード${all.length}語`, list: all}
  ];
  COURSE.subjects.forEach(sj => L.push({id: "s" + sj.no, t: `科目${sj.no}　${sj.title}`, d: "", list: all.filter(g => chOf(g.ch).subject === sj.no), subj: true}));
  return L;
}

function cardsHome(want){
  const d = cdb(), L = decks(d), all = G();
  const nKnown = all.filter(g => known(d.c[g.term])).length, nSeen = all.filter(g => d.c[g.term]).length;
  const locked = x => guest && !FREE_DECKS.includes(x.id);
  if (want && L.some(x => x.id === want && x.list.length)) return locked({id: want}) ? cardsGate(want) : startCards(want);
  const btn = x => `<button class="cd-deck ${x.list.length ? "" : "empty"} ${locked(x) ? "locked" : guest ? "free" : ""}" data-id="${x.id}" ${x.list.length ? "" : "disabled"}><b>${locked(x) ? "🔒 " : ""}${esc(x.t)}${guest && !locked(x) ? `<em class="cd-free">登録なしで使えます</em>` : ""}</b><span>${x.d ? esc(x.d) + "・" : ""}${x.list.length}枚${x.subj ? `（覚えた ${x.list.filter(g => known(d.c[g.term])).length}）` : ""}${locked(x) ? "・無料登録で使えます" : ""}</span></button>`;
  const freeN = L.filter(x => FREE_DECKS.includes(x.id)).reduce((a, x) => a + x.list.length, 0);
  $("#view").innerHTML = `<div class="eyebrow">FLASHCARDS</div><h1>暗記カード</h1>
    ${guest ? `<div class="dg-next"><b>${L.filter(x => FREE_DECKS.includes(x.id)).map(x => esc(x.t.replace(/　.*/, ""))).join("と")}の束（${freeN}枚）は、登録なしで使えます</b><span>シラバスのキーワードを、表に言葉・裏に一言の説明のカードにしました。ほかの科目の束、今日の復習、弱点診断で間違えた言葉の束は、無料の登録（メールアドレスだけ）で使えます。登録すると、記録がほかの端末とも同じになります。</span><a class="btn ghost" href="${ROOT}login/?next=${encodeURIComponent("learn/#cards")}">無料で登録・ログインする</a></div>` : ""}
    <div class="cd-stats"><div><b>${nKnown}</b><span>覚えた</span></div><div><b>${nSeen - nKnown}</b><span>学習中</span></div><div><b>${all.length - nSeen}</b><span>まだ見ていない</span></div></div>
    <div class="dg-meter big"><i style="width:${Math.round(nKnown / all.length * 100)}%"></i></div>
    <div class="cd-dir" role="radiogroup" aria-label="カードの向き"><span>表に出すもの</span>
      <label><input type="radio" name="dir" value="t2d" ${d.dir === "t2d" ? "checked" : ""}> 言葉</label>
      <label><input type="radio" name="dir" value="d2t" ${d.dir === "d2t" ? "checked" : ""}> 説明（言葉を思い出す）</label></div>
    <h2 class="cd-h">束を選ぶ（1回${ROUND}枚まで）</h2>
    <div class="cd-decks">${L.filter(x => !x.subj).map(btn).join("")}</div>
    <h2 class="cd-h">科目ごと</h2>
    <div class="cd-decks">${L.filter(x => x.subj).map(btn).join("")}</div>
    <p class="dg-small">「まだ」は今日のうちにもう一度、「あいまい」は明日、「覚えた」は3日後・7日後・14日後・30日後と、覚えた度合いに合わせて間をあけて出します。キーボードでは、スペースでめくり、1・2・3で答えられます。</p>
    <div class="actions"><a class="btn ghost" href="#diag">弱点診断（詳細版）</a><a class="btn ghost" href="#glossary">用語集</a><a class="btn ghost" href="${HOME}">マイページへ</a></div>`;
  document.querySelectorAll('input[name="dir"]').forEach(r => r.onchange = () => { const x = cdb(); x.dir = r.value; saveC(x); });
  document.querySelectorAll(".cd-deck").forEach(b => b.onclick = () => locked({id: b.dataset.id}) ? cardsGate(b.dataset.id) : startCards(b.dataset.id));
  top();
}

function startCards(id){
  if (guest && !FREE_DECKS.includes(id)) return cardsGate(id);
  const d = cdb(), deck = decks(d).find(x => x.id === id);
  if (!deck || !deck.list.length) return cardsHome();
  const t = today();
  // 並び：出し直しの日が来たもの（古い順）→ まだ見ていないもの → 覚えていないもの → 残り
  const rank = g => { const r = d.c[g.term]; return !r ? 1 : r.due <= t ? 0 : !known(r) ? 2 : 3; };
  const list = shuffle(deck.list).sort((a, b) => rank(a) - rank(b) || ((d.c[a.term] || {}).due || "").localeCompare((d.c[b.term] || {}).due || "")).slice(0, ROUND);
  cs = {deck, q: list, at: 0, flip: false, res: {again: 0, hard: 0, good: 0}, again: new Set()};
  history.replaceState(null, "", "#cards/" + id);
  cardShow();
}

function cardShow(){
  const g = cs.q[cs.at];
  if (!g) return cardsDone();
  const d = cdb(), c = chOf(g.ch), r = d.c[g.term];
  const front = d.dir === "d2t" ? `<p class="cd-def">${esc(mask(g))}</p><small>この説明に当てはまる言葉は？</small>` : `<p class="cd-term">${esc(g.term)}</p><small>どんな意味？</small>`;
  const back = `<p class="cd-term">${esc(g.term)}</p><p class="cd-def">${esc(g.summary)}</p>${yomi(g).length ? `<p class="cd-yomi">読み方：${yomi(g).map(([w, r]) => `${esc(w)}＝${esc(r)}`).join("、")}</p>` : ""}<a class="cd-link" href="#${c.id}/${g.step}">${chName(c.no)}　${esc(c.title)}で学ぶ →</a>`;
  $("#view").innerHTML = `<div class="dg-bar" aria-hidden="true"><i style="width:${Math.round(cs.at / cs.q.length * 100)}%"></i></div>
    <div class="eyebrow">${esc(cs.deck.t)}　${cs.at + 1} / ${cs.q.length}</div>
    <button class="cd-card ${cs.flip ? "flip" : ""}" id="cd-card" aria-live="polite"><span class="cd-tag">${r ? (known(r) ? "覚えた" : "学習中") : "はじめて"}・科目${c.subject}</span>
      <div class="cd-face">${cs.flip ? back : front}</div>${cs.flip ? "" : `<span class="cd-hint">タップしてめくる</span>`}</button>
    ${cs.flip ? `<div class="cd-ans"><button class="btn cd-again" data-a="again"><b>まだ</b><span>もう一度</span></button><button class="btn cd-hard" data-a="hard"><b>あいまい</b><span>明日</span></button><button class="btn cd-good" data-a="good"><b>覚えた</b><span>${BOX_DAYS[nextBox(r)]}日後</span></button></div>` : ""}
    <div class="actions dg-foot"><button class="btn ghost" id="cd-quit">やめて一覧へ</button></div>`;
  $("#cd-card").onclick = () => { if (!cs.flip) { cs.flip = true; cardShow(); } };
  document.querySelectorAll(".cd-ans .btn").forEach(b => b.onclick = () => answer(b.dataset.a));
  $("#cd-quit").onclick = () => { cs = null; history.replaceState(null, "", "#cards"); cardsHome(); };
}

function answer(a){
  const g = cs.q[cs.at], d = cdb(), r = d.c[g.term] || {b: 0, n: 0};
  r.n = (r.n || 0) + 1; r.at = today();
  if (a === "again") { r.b = 0; r.due = today(); if (!cs.again.has(g.term)) { cs.again.add(g.term); cs.q.push(g); } }
  else if (a === "hard") { r.b = 1; r.due = addDays(1); }
  else { r.b = nextBox(r); r.due = addDays(BOX_DAYS[r.b]); }
  d.c[g.term] = r; saveC(d);
  cs.res[a]++; cs.at++; cs.flip = false;
  if (window.FOCUS && FOCUS.answered) try { FOCUS.answered(a === "good"); } catch (e) {}
  cardShow();
}

function cardsDone(){
  const r = cs.res, deck = cs.deck; cs = null;
  const d = cdb(), dueLeft = G().filter(g => d.c[g.term] && d.c[g.term].due <= today()).length;
  $("#view").innerHTML = `<div class="eyebrow">DONE</div><h1>おつかれさまでした</h1>
    <div class="cd-stats"><div><b>${r.good}</b><span>覚えた</span></div><div><b>${r.hard}</b><span>あいまい</span></div><div><b>${r.again}</b><span>まだ</span></div></div>
    <p>${esc(deck.t)}を1回まわしました。${dueLeft && !guest ? `今日の復習が、あと${dueLeft}枚あります。` : (guest ? "" : "今日の復習は終わりです。") + "「覚えた」のカードは、日をあけてもう一度出ます。"}</p>
    <div class="actions">${dueLeft && !guest ? `<button class="btn warm" id="cd-due">今日の復習を続ける</button>` : ""}<button class="btn ghost" id="cd-more">同じ束をもう1回</button><button class="btn ghost" id="cd-list">束の一覧へ</button></div>`
    + (guest ? `<div class="dg-next"><b>ほかの科目の束も使うには</b><span>科目3〜6の束と、忘れかけた言葉だけを出す「今日の復習」は、無料の登録（メールアドレスだけ）で使えます。</span><a class="btn warm" href="${ROOT}login/?next=${encodeURIComponent("learn/#cards")}">無料で登録する</a></div>` : "") + D.fbLine("暗記カード");
  const b = $("#cd-due"); if (b) b.onclick = () => startCards("due");
  $("#cd-more").onclick = () => startCards(deck.id);
  $("#cd-list").onclick = toCardsTop;
  history.replaceState(null, "", "#cards");
  top();
}
document.addEventListener("keydown", e => {
  if (!cs || !/^#cards/.test(location.hash) || e.target.matches("input,textarea")) return;
  if (e.key === " " && !cs.flip) { e.preventDefault(); cs.flip = true; cardShow(); }
  else if (cs.flip && ["1", "2", "3"].includes(e.key)) answer(["again", "hard", "good"][+e.key - 1]);
});

window.SDB_ROUTES = (window.SDB_ROUTES || []).concat([[/^#diag$/, renderDiag], [/^#cards(\/\w+)?$/, renderCards]]);
})();
