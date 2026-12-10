// 集中デザイン版（2026-12-05）：学習の記録（連続日数・今日の目標）、ステップ完了や正解のフィードバック、節目のお祝い。
// 学習を助ける範囲にとどめる：連続が切れても責めない、通知で呼び戻さない、ポイントや景品は出さない。
(function(){
const KEY = "sdb-focus-v1";
// 日本語以外の学習画面では、ページが読み込む I18N（learn/i18n/<言語>.js）の訳を使う（engine.js と同じ決まり）
const tr = (s, v) => { const r = (window.I18N && I18N[s]) || s; return v ? r.replace(/\{(\w+)\}/g, (m, k) => v[k] !== undefined ? v[k] : m) : r; };
const load = () => S2D.store.get(KEY, {});
const save = v => S2D.store.set(KEY, v);
const pad = n => String(n).padStart(2, "0");
const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dkey(new Date());
const daysAgo = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; };

function data(){ const v = load(); v.days = v.days || {}; v.goal = v.goal || 3; return v; }
function streak(v){
  v = v || data();
  let n = 0, start = v.days[today()] ? 0 : 1;   // 今日まだでも、昨日まで続いていれば数える
  for (let i = start; ; i++) { if (v.days[dkey(daysAgo(i))]) n++; else break; }
  return {n, todayDone: !!v.days[today()]};
}
function todaySteps(v){ v = v || data(); return (v.days[today()] || {}).steps || 0; }

// ---- 画面の下に出る短いお知らせ ----
let tt = null;
function toast(html, kind){
  let el = document.getElementById("toast");
  if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite"); document.body.appendChild(el); }
  el.className = "toast " + (kind || "");
  el.innerHTML = html;
  requestAnimationFrame(() => el.classList.add("on"));
  clearTimeout(tt); tt = setTimeout(() => el.classList.remove("on"), 2600);
}

// ---- 節目だけの小さな紙吹雪（動きを減らす設定なら出さない） ----
function burst(){
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = document.createElement("div"); box.className = "burst"; box.setAttribute("aria-hidden", "true");
  const cols = ["var(--gold)", "var(--main)", "var(--ok)", "var(--sky)"];
  let s = 7;
  const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 28; i++) {
    const p = document.createElement("i");
    const a = rnd() * Math.PI * 2, r = 90 + rnd() * 160;
    p.style.setProperty("--x", Math.round(Math.cos(a) * r) + "px");
    p.style.setProperty("--y", Math.round(Math.sin(a) * r - 60) + "px");
    p.style.setProperty("--r", Math.round(rnd() * 540 - 270) + "deg");
    p.style.background = cols[i % cols.length];
    p.style.animationDelay = Math.round(rnd() * 120) + "ms";
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 1600);
}

// ---- 学習した日を記録する ----
function mark(kind){
  const v = data(), t = today(), before = streak(v);
  const d = v.days[t] = v.days[t] || {steps:0, answers:0};
  if (kind === "step") d.steps++; else d.answers++;
  // 古い記録は120日分だけ残す
  const keys = Object.keys(v.days).sort(); while (keys.length > 120) delete v.days[keys.shift()];
  save(v);
  const after = streak(v);
  updateChip();
  return {first: !before.todayDone, streak: after.n, steps: d.steps, goal: v.goal};
}

let combo = 0;
const FOCUS = {
  data, streak, todaySteps, toast, burst,
  setGoal(n){ const v = data(); v.goal = n; save(v); },
  // 理解チェック・○✕・テストの1問に答えたとき
  answered(ok){
    const m = mark("answer");
    combo = ok ? combo + 1 : 0;
    if (m.first) toast(tr("今日の学習を記録しました　<b>連続 {n}日</b>", {n: m.streak}), "gold");
    else if (ok && combo >= 3 && combo % 3 === 0) toast(tr("<b>{n}問つづけて正解</b>", {n: combo}), "ok");
  },
  // ステップを初めて終えたとき（done, total はステップ数）
  stepDone(done, total){
    const m = mark("step");
    const left = total - done;
    if (left === 0) { burst(); toast(tr("<b>この章のステップをすべて終えました</b>"), "gold"); return; }
    if (m.steps === m.goal) { burst(); toast(tr("<b>今日の目標 {g}ステップ 達成</b>　連続 {n}日", {g: m.goal, n: m.streak}), "gold"); return; }
    toast(`${tr("ステップ完了")}　<b>${done} / ${total}</b>　${left === 1 ? tr("残り1ステップ") : tr("あと{n}ステップ", {n: left})}`, "ok");
  },
  // 節目（テスト合格・自己ベスト）
  milestone(text){ burst(); toast(text, "gold"); },
  // 講座トップの「今日の学習」パネル
  panel(resume){
    const v = data(), s = streak(v), steps = todaySteps(v), g = v.goal;
    const week = [6,5,4,3,2,1,0].map(i => { const d = daysAgo(i), k = dkey(d), on = !!v.days[k];
      return `<li class="${on ? "on" : ""} ${i === 0 ? "now" : ""}" title="${d.getMonth() + 1}/${d.getDate()}"><span>${tr("日月火水木金土").split(tr("日月火水木金土").length > 7 ? "," : "")[d.getDay()]}</span><i></i></li>`; }).join("");
    const pct = Math.min(100, Math.round(steps / g * 100));
    const msg = s.n === 0 ? tr("今日1ステップ進めると、記録が始まります。")
      : s.todayDone ? tr("今日も学習しました。") : tr("昨日まで {n}日つづいています。", {n: s.n});
    return `<section class="today" aria-label="${tr("今日の学習")}">
      <div class="resume">${resume || ""}</div>
      <div class="habit">
        <div class="streak"><b>${s.n}</b><span>${tr("日連続")}</span></div>
        <ol class="week" aria-label="${tr("この7日間")}">${week}</ol>
        <p class="hmsg">${msg}</p>
        <div class="goal"><div class="gbar" role="progressbar" aria-valuemin="0" aria-valuemax="${g}" aria-valuenow="${Math.min(steps, g)}"><i style="width:${pct}%"></i></div>
          <span>${tr("今日")} <b>${steps}</b> / <label for="goalsel" class="vh">${tr("今日の目標")}</label><select id="goalsel">${[1,3,5].map(n => `<option value="${n}" ${n === g ? "selected" : ""}>${n}</option>`).join("")}</select> ${tr("ステップ")}</span></div>
      </div></section>`;
  },
  bindPanel(){ const s = document.getElementById("goalsel"); if (s) s.onchange = () => { FOCUS.setGoal(+s.value); if (window.SDB && SDB.rerender) SDB.rerender(); }; },
};
function updateChip(){
  const el = document.getElementById("streak"); if (!el) return;
  const s = streak();
  el.innerHTML = `<span class="flame" aria-hidden="true"></span><b>${s.n}</b>${tr("日")}`;
  el.title = tr("連続 {n}日 学習", {n: s.n});
  el.classList.toggle("lit", s.todayDone);
  // 押すと、何の数字かの補足を出す（2026-12-10 佐藤さんの指示。「1日」だけでは何か分からない）
  if (!el.dataset.tip) {
    el.dataset.tip = "1"; el.setAttribute("role", "button"); el.tabIndex = 0; el.setAttribute("aria-expanded", "false");
    const open = () => {
      let tip = document.getElementById("streak-tip");
      if (tip) { tip.remove(); el.setAttribute("aria-expanded", "false"); return; }
      const n = streak().n, r = el.getBoundingClientRect();
      tip = document.createElement("div"); tip.id = "streak-tip"; tip.className = "streak-tip"; tip.setAttribute("role", "tooltip");
      tip.innerHTML = `<b>${tr("連続学習日数")}：${tr("{n}日", {n})}</b><p>${tr("1ステップ以上進めた日が、何日続いているかです。今日まだ学んでいなくても、昨日まで続いていれば数えます。")}</p><p>${tr("金色の丸は、今日もう学んだ印です。")}</p>`;
      tip.style.top = (r.bottom + 8) + "px";
      const w = Math.min(300, innerWidth - 16);   // 画面の端からはみ出さないよう、左右に8pxあける
      tip.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + "px";
      document.body.appendChild(tip); el.setAttribute("aria-expanded", "true");
    };
    el.addEventListener("click", e => { e.stopPropagation(); open(); });
    el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    document.addEventListener("click", () => { const t = document.getElementById("streak-tip"); if (t) { t.remove(); el.setAttribute("aria-expanded", "false"); } });
    addEventListener("scroll", () => { const t = document.getElementById("streak-tip"); if (t) { t.remove(); el.setAttribute("aria-expanded", "false"); } }, {passive: true});
  }
}
window.FOCUS = FOCUS;
document.addEventListener("DOMContentLoaded", updateChip);
})();
