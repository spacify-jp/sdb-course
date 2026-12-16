// 独自資格の本試験の合否の判定（exam/desk/、data-page="exam-desk"。2026-12-12）。運営の人（advisor_staff）だけ
// 1 回を選ぶ → 2 問題の分析（正答率・識別力。識別力がマイナスの問題は正解の誤りを疑う）→ 全員正解にする問題に印
// 3 受験した人の一覧（点・分野・使った時間・操作の記録・答える速さ）。毎回見なくてよい。記録の回数が多い人と、答えの間が長く空くことが多い人にだけ印が出る。時刻を開いて確かめ、不正なら「不合格にする」
// 4 答えの並びがよく似た2人（exam_pairs。相談の疑い）
// 4 合格点を入れて「合否を確定する」→ passed / failed と合格証。結果のメールは非公開のリポジトリの ops/exam/notify.py が送る
// 関数は supabase/exam_live.sql（exam_desk・exam_item_stats・exam_decide・exam_disqualify）。ブラウザのダイアログは使わない
(function(){
  if (document.body.dataset.page !== "exam-desk") return;
  const A = window.S2D && window.S2D.auth;
  const $ = s => document.querySelector(s);
  const esc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const EV = {blur: "画面を離れた", fullscreen_exit: "全画面の解除", copy: "コピー"};
  const FLAG = 5;
  const GAP_SEC = 240, GAP_FLAG = 3;   // 次の答えまで4分以上空いた回数がこの数以上で印（調べものの疑い）   // 画面を離れた・全画面の解除・コピーを合わせてこの回数以上で印（うっかりの1〜2回は印にしない）
  const box = $("#edesk");
  let sb = null, round = "", data = null, stats = [], pairs = [], voids = new Set(), armed = "";

  async function rpc(fn, args){ const {data, error} = await sb.rpc(fn, args || {}); if (error) throw new Error(error.message || "error"); return data; }
  const say = (t, bad) => { const p = $("#e-msg"); if (p) { p.textContent = t; p.style.color = bad ? "var(--ng)" : ""; } };

  async function init(){
    await A.ready;
    if (!A.user) { box.innerHTML = `<p>ログインしてください。</p>`; return; }
    sb = await A.client();
    const {data: rounds} = await sb.from("exam_rounds").select("id,title,status,starts_at,ends_at").order("created_at");
    round = new URLSearchParams(location.search).get("round") || (rounds || [])[0]?.id || "";
    box.innerHTML = `<p><label>回 <select id="e-round">${(rounds || []).map(r => `<option value="${esc(r.id)}"${r.id === round ? " selected" : ""}>${esc(r.title)}</option>`).join("")}</select></label>
      <span id="e-msg" style="margin-left:12px"></span></p><div id="e-body"></div>`;
    $("#e-round").onchange = e => { round = e.target.value; history.replaceState(null, "", "?round=" + encodeURIComponent(round)); load(); };
    load();
  }

  async function load(){
    $("#e-body").innerHTML = "<p>読み込んでいます…</p>";
    try { [data, stats, pairs] = await Promise.all([rpc("exam_desk", {p_round: round}), rpc("exam_item_stats", {p_round: round}), rpc("exam_pairs", {p_round: round}).catch(() => [])]); }
    catch(e) { $("#e-body").innerHTML = `<p>読み込めませんでした（${esc(e.message)}）。運営の人のアカウントでログインしているか、exam_live.sql を実行したかを確かめてください。</p>`; return; }
    voids = new Set((data.plan && data.plan.void_items) || []);
    render();
  }

  function render(){
    const rows = data.rows || [], plan = data.plan || {}, done = rows.filter(r => r.finished_at);
    const pace = r => {   // 答えた時刻の間（始めた時刻から順に）
      const ts = [Date.parse(r.started_at), ...Object.values(r.answer_at || {}).map(Date.parse)].filter(Boolean).sort((a, b) => a - b);
      let long = 0, max = 0; for (let i = 1; i < ts.length; i++) { const g = (ts[i] - ts[i - 1]) / 1000; max = Math.max(max, g); if (g >= GAP_SEC) long++; }
      return {long, max: Math.round(max / 60)};
    };
    const flagged = r => Object.entries(r.events || {}).filter(([k]) => EV[k]).reduce((a, [, b]) => a + b, 0) >= FLAG || pace(r).long >= GAP_FLAG;
    const bad = stats.filter(s => s.n >= 10 && (s.d < 0.2 || s.p < 0.3 || s.p > 0.95));
    $("#e-body").innerHTML = `
    <section class="panel"><h2>1 合否を確定する</h2>
      <p>申し込み ${rows.length} 人、提出 ${done.length} 人、問題 ${esc(plan.n || "")} 問。全員正解にする問題 ${voids.size} 問。</p>
      <p><label>合格点 <input type="number" id="e-pass" value="${esc(plan.pass_score || "")}" style="width:80px"> 点以上</label>
        <button class="btn gold" type="button" id="e-decide">合否を確定する</button></p>
      <p class="t-note">確定すると、合格・不合格が付き、合格者に合格証が出ます。結果のメールは1時間以内に送られます。確定のやり直しはできますが、出した合格証は取り消されません（不正のときだけ、下の一覧の「不合格にする」で取り消す）。</p></section>
    <section class="panel"><h2>2 問題の分析（見直す候補 ${bad.length} 問）</h2>
      <p class="t-note">受験者10人以上の問題で、識別力0.20未満・正答率0.30未満か0.95超のもの。識別力がマイナスの問題は、正解の誤りを疑ってください。誤りなら「全員正解」に印を付けます。</p>
      <div style="overflow:auto"><table class="plan-terms"><thead><tr><th>全員正解</th><th>問題</th><th>分野</th><th>受験者</th><th>正答率</th><th>識別力</th><th>問題文（頭）</th></tr></thead><tbody>
      ${stats.map(s => `<tr${s.d < 0 ? ' style="background:#fde8e6"' : bad.includes(s) ? ' style="background:#fff4d6"' : ""}><td><input type="checkbox" data-void="${esc(s.item)}"${voids.has(s.item) ? " checked" : ""}></td>
        <td>${esc(s.item)}</td><td>${esc(s.subject)}</td><td>${s.n}</td><td>${s.p}</td><td>${s.d}</td><td>${esc(s.q)}</td></tr>`).join("")}</tbody></table></div></section>
    <section class="panel"><h2>3 受験した人（要確認 ${done.filter(flagged).length} 人）</h2>
      <p class="t-note">操作の記録（画面を離れた・全画面の解除・コピー）が合わせて${FLAG}回以上か、次の答えまで${GAP_SEC / 60}分以上空いたことが${GAP_FLAG}回以上ある人にだけ色を付けています。色の付いた人は「時刻を見る」で確かめてください。</p>
      <div style="overflow:auto"><table class="plan-terms"><thead><tr><th>受験番号</th><th>名前</th><th>状態</th><th>点（全員正解の分を含む）</th><th>使った時間</th><th>操作の記録</th><th>答える速さ</th><th>時刻</th><th></th></tr></thead><tbody>
      ${rows.map(r => `<tr${r.finished_at && flagged(r) ? ' style="background:#fff4d6"' : ""}><td>${esc(r.exam_no)}</td><td>${esc(r.name)}</td><td>${esc(r.status)}${r.decided ? "（確定）" : ""}</td>
        <td>${r.finished_at ? esc(r.score) : r.sitting ? "受験中" : "未受験"}</td><td>${r.sitting ? esc(r.minutes_used) + "分" : ""}</td>
        <td>${Object.entries(r.events || {}).map(([k, v]) => `${esc(EV[k] || k)} ${v}`).join("、") || (r.sitting ? "なし" : r.code_sent ? "コード送付済み" : "")}</td>
        <td>${r.sitting ? (p => `最長の間 ${p.max}分、${GAP_SEC / 60}分以上 ${p.long}回`)(pace(r)) : ""}</td>
        <td>${r.sitting && (r.log || []).length ? `<button class="btn line small" type="button" data-log="${esc(r.sitting)}">時刻を見る</button>` : ""}</td>
        <td>${r.finished_at ? `<button class="btn line small" type="button" data-dq="${esc(r.entry)}">不合格にする</button>` : ""}</td></tr>
        <tr hidden id="ph-${esc(r.sitting)}"><td colspan="9"></td></tr>`).join("")}</tbody></table></div></section>
    <section class="panel"><h2>4 答えの並びがよく似た2人（${pairs.length} 組）</h2>
      <p class="t-note">2人とも同じ問題をまちがえ、しかも同じ選択肢を選んだ数が8問以上で、2人ともまちがえた問題の4分の3以上になる組です。相談の疑いがあります。受けた時刻と操作の記録もあわせて確かめてください。</p>
      ${pairs.length ? `<table class="plan-terms"><thead><tr><th>受験番号</th><th>受験番号</th><th>同じ問題</th><th>2人ともまちがい</th><th>同じ選択肢でまちがい</th></tr></thead><tbody>${pairs.map(p => `<tr><td>${esc(p.a)}</td><td>${esc(p.b)}</td><td>${p.shared}</td><td>${p.both_wrong}</td><td>${p.same_wrong}</td></tr>`).join("")}</tbody></table>` : "<p>ありません。</p>"}</section>`;
    $("#e-body").querySelectorAll("[data-void]").forEach(c => c.onchange = () => { c.checked ? voids.add(c.dataset.void) : voids.delete(c.dataset.void); say(`全員正解にする問題 ${voids.size} 問（確定で反映）`); });
    $("#e-body").querySelectorAll("[data-log]").forEach(b => b.onclick = () => showLog(b.dataset.log));
    $("#e-body").querySelectorAll("[data-dq]").forEach(b => b.onclick = () => twice(b, "dq:" + b.dataset.dq, "もう一度押すと不合格にします", async () => { await rpc("exam_disqualify", {p_entry: b.dataset.dq}); say("不合格にしました"); load(); }));
    $("#e-decide").onclick = () => {
      const pass = parseInt($("#e-pass").value, 10);
      if (!(pass > 0)) return say("合格点を入れてください", true);
      twice($("#e-decide"), "decide", `もう一度押すと、${pass}点以上を合格として確定します`, async () => {
        const r = await rpc("exam_decide", {p_round: round, p_pass: pass, p_void: [...voids]});
        say(`確定しました。合格 ${r.passed} 人、不合格 ${r.failed} 人、新しい合格証 ${r.certificates} 枚`); load();
      });
    };
  }
  // 大事な操作は2回押しで確定（ダイアログを使わない）
  function twice(btn, key, note, fn){
    if (armed !== key) { armed = key; say(note); setTimeout(() => { if (armed === key) { armed = ""; say(""); } }, 6000); return; }
    armed = ""; btn.disabled = true; fn().catch(e => say("できませんでした　" + e.message, true)).finally(() => { btn.disabled = false; });
  }
  // 操作の記録の時刻（始めてから何分何秒か）
  function showLog(sit){
    const row = $("#ph-" + sit), r = (data.rows || []).find(x => x.sitting === sit); if (!row || !r) return;
    if (!row.hidden) { row.hidden = true; return; }
    const t0 = Date.parse(r.started_at);
    const at = t => { const s = Math.max(0, Math.round((Date.parse(t) - t0) / 1000)); return `${Math.floor(s / 60)}分${String(s % 60).padStart(2, "0")}秒`; };
    row.hidden = false;
    row.firstElementChild.innerHTML = `<p class="t-note">始めてからの時間　${(r.log || []).map(x => `${esc(at(x.t))} ${esc(EV[x.k] || x.k)}`).join("、")}</p>`;
  }
  document.addEventListener("DOMContentLoaded", init);
  if (document.readyState !== "loading") init();
})();
