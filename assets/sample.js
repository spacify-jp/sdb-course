// 独自資格の無料サンプル問題（公開ページ）。答えるとすぐに正解と解説を出す。
// 答えの記録は S2D.store の "sdb-cert-<資格>-sample" に残す（ログインしている人は sync.js が合わせる）。
(function(){
  const el = document.getElementById("sample-quiz");
  const raw = document.getElementById("sample-data");
  if (!el || !raw) return;
  const data = JSON.parse(raw.textContent);
  const store = window.S2D && window.S2D.store;
  const KEY = "sdb-cert-" + data.id + "-sample";
  const KANA = ["ア", "イ", "ウ", "エ"];
  let rec = (store && store.get(KEY, null)) || {answers: {}};
  const save = () => { rec.at = new Date().toISOString(); if (store) store.set(KEY, rec); };
  const h = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));

  function score(){
    const box = document.getElementById("sample-score");
    if (!box) return;
    const n = data.questions.length;
    const done = Object.keys(rec.answers).length;
    const ok = data.questions.filter((q, i) => rec.answers[i] === q.a).length;
    box.innerHTML = `<p class="eyebrow" style="margin:0 0 4px">Score</p><p style="margin:0;font-size:15px"><b class="num" style="font-size:26px">${ok}</b> / ${n}問 正解</p>` +
      `<p style="margin:4px 0 10px;font-size:13px;color:var(--muted)">答えた問題 ${done} / ${n}` + (done === n ? `　正答率 ${Math.round(ok / n * 100)}%` : "") + `</p>` +
      (done ? `<button type="button" class="btn small ghost" id="sample-reset">はじめから解き直す</button>` : "");
    const b = document.getElementById("sample-reset");
    if (b) b.onclick = () => { rec = {answers: {}}; save(); render(); window.scrollTo({top: 0, behavior: "smooth"}); };
  }

  function render(){
    el.innerHTML = data.questions.map((q, i) => {
      const got = rec.answers[i];
      const done = got !== undefined;
      const opts = q.c.map((c, j) => {
        let cls = "";
        if (done && j === q.a) cls = " is-right";
        else if (done && j === got) cls = " is-wrong";
        return `<button type="button" class="sq-opt${cls}" data-q="${i}" data-o="${j}"${done ? " disabled" : ""}><span class="sq-k">${KANA[j]}</span><span>${h(c)}</span></button>`;
      }).join("");
      const res = done ? `<div class="sq-exp ${got === q.a ? "ok" : "ng"}"><b>${got === q.a ? "正解" : "不正解"}</b>　正解は ${KANA[q.a]}。${h(q.e)}</div>` : "";
      return `<section class="panel sq" id="q${i + 1}"><p class="sq-no">問${i + 1}</p><p class="sq-q">${h(q.q)}</p><div class="sq-opts">${opts}</div>${res}</section>`;
    }).join("");
    el.querySelectorAll(".sq-opt").forEach(b => b.addEventListener("click", () => {
      rec.answers[+b.dataset.q] = +b.dataset.o; save(); render();
    }));
    score();
  }
  render();
})();
