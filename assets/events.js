// 月1回の無料勉強会（events/。scripts/events.py が作るページで使う）。
// 会場（window.EVENT があるページ）は、時刻で「開始前」「配信中」「見逃し配信」を切り替える。
//   配信中に入った人は、その時点のスライドと音声の位置から一緒に聞く（巻き戻しはしない）。終わったあとは最初から見られる。
//   音声の無いスライドは、字幕だけで決まった秒数だけ進む。
// 申し込みは Supabase の event_signups に入れるだけ（supabase/events.sql）。取り消しは events/cancel/?t=<番号>。
// 記録の読み書きは S2D.store を通す（どこから来たかの sdb-src-v1 を一緒に送る）。ブラウザのダイアログは使わない
(function () {
  "use strict";
  var SB = "https://zwzmcagvyjtxgtvegcxn.supabase.co", KEY = "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8";
  var H = {apikey: KEY, "Content-Type": "application/json"};
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]; }); };
  var root = (function () { var l = document.querySelector('link[href$="assets/events.css"]'); return l ? l.getAttribute("href").replace(/assets\/events\.css$/, "") : "../"; })();

  function src() {
    try { var v = window.S2D && S2D.store ? S2D.store.get("sdb-src-v1", null) : null; return v ? String(v.s || "") + (v.c ? ":" + v.c : "") : ""; } catch (e) { return ""; }
  }

  // 申し込み
  function bindSignup(box) {
    var f = $(".ev-form", box); if (!f) return;
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var msg = $(".ev-msg", f), btn = $("button", f);
      var email = f.email.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = "メールアドレスを確かめてください。"; return; }
      btn.disabled = true; msg.textContent = "送っています…";
      fetch(SB + "/rest/v1/event_signups", {method: "POST", headers: Object.assign({Prefer: "return=minimal"}, H),
        body: JSON.stringify({session: box.getAttribute("data-session"), email: email, every: !!f.every.checked, src: src().slice(0, 80)})})
        .then(function (r) {
          if (r.ok || r.status === 409) {
            f.innerHTML = '<p class="ev-done">申し込みました。受け付けのメールをお送りします（届くまで1時間ほどかかることがあります）。前日と当日にも、会場のリンクをお送りします。</p>';
          } else throw new Error(r.status);
        })
        .catch(function () { btn.disabled = false; msg.textContent = "送れませんでした。時間をおいてもう一度お試しください。"; });
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll(".ev-signup[data-session]"), bindSignup);

  // 取り消し
  var cancel = $("#ev-cancel");
  if (cancel) {
    var t = new URLSearchParams(location.search).get("t") || "";
    if (!/^[0-9a-f-]{36}$/.test(t)) { cancel.innerHTML = "<p>リンクが正しくありません。お送りしたメールのリンクから開いてください。</p>"; }
    else fetch(SB + "/rest/v1/rpc/event_cancel", {method: "POST", headers: H, body: JSON.stringify({p_token: t})})
      .then(function (r) { return r.json(); })
      .then(function (d) {
        cancel.innerHTML = d === "ok"
          ? '<p>申し込みと、毎月の勉強会の案内を取り消しました。これからは案内をお送りしません。</p><p><a href="' + root + 'events/">無料勉強会のページへ</a></p>'
          : "<p>取り消す申し込みが見つかりませんでした。すでに取り消し済みかもしれません。</p>";
      })
      .catch(function () { cancel.innerHTML = "<p>いま取り消せませんでした。時間をおいてもう一度開いてください。</p>"; });
  }

  var EV = window.EVENT, stage = $("#ev-stage");
  if (!EV || !stage) return;
  var T0 = Date.parse(EV.starts), T1 = Date.parse(EV.ends);
  var at = [], acc = 0;
  EV.slides.forEach(function (s) { at.push(acc); acc += s.sec; });
  var mode = "", cur = -1, audio = null, timer = null, joined = false, paused = false, muted = false;

  function phase() { var n = Date.now(); return n < T0 ? "before" : n < T1 ? "live" : "after"; }
  function hms(sec) {
    sec = Math.max(0, Math.floor(sec));
    var d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    return (d ? d + "日 " : "") + (d || h ? h + "時間 " : "") + m + "分 " + (d ? "" : s + "秒");
  }
  function startTime() { var d = new Date(T0); return (d.getMonth() + 1) + "月" + d.getDate() + "日 " + d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0"); }

  function stop() { if (audio) { audio.pause(); audio.onended = null; audio = null; } clearTimeout(timer); timer = null; }

  function slideHTML(i) {
    var s = EV.slides[i];
    return '<div class="ev-slide"><p class="ev-no">' + (i + 1) + " / " + EV.slides.length + "</p><h3>" + esc(s.h) + "</h3>" +
      (s.pts && s.pts.length ? "<ul>" + s.pts.map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("") + "</ul>" : "") +
      '</div><p class="ev-cap">' + esc(s.say) + "</p>";
  }

  // スライド i を、そのスライドの中の off 秒から流す
  function play(i, off) {
    stop();
    if (i >= EV.slides.length) return finish();
    cur = i;
    var s = EV.slides[i];
    $(".ev-screen", stage).innerHTML = slideHTML(i);
    bar();
    if (paused) return;
    if (s.audio) {
      audio = new Audio(root + s.audio);
      audio.muted = muted;
      audio.addEventListener("loadedmetadata", function () { if (off > 0 && off < audio.duration) audio.currentTime = off; }, {once: true});
      audio.onended = function () { play(i + 1, 0); };
      audio.play().catch(function () { audio = null; timer = setTimeout(function () { play(i + 1, 0); }, (s.sec - off) * 1000); });
    } else {
      timer = setTimeout(function () { play(i + 1, 0); }, Math.max(1, s.sec - off) * 1000);
    }
  }
  function bar() {
    var b = $(".ev-bar i", stage); if (b) b.style.width = Math.round((at[cur] || 0) / acc * 100) + "%";
  }

  function finish() {
    stop();
    var sc = $(".ev-screen", stage);
    if (sc) sc.innerHTML = '<div class="ev-slide ev-end"><h3>講義はここまでです</h3><p>確かめの3問に進みましょう。質問は、下の「サットAIに質問する」からどうぞ。</p></div>';
    showQuiz();
  }

  function render() {
    var p = phase();
    if (p === mode && p !== "before") return;
    if (p === "before") {
      mode = p;
      stage.innerHTML = '<div class="ev-wait"><p class="ev-badge">開始まで</p><p class="ev-count">' + hms((T0 - Date.now()) / 1000) +
        "</p><p>" + esc(startTime()) + " に、このページで始まります。時間になったら、このページを開いたまま「参加する」を押してください。</p></div>";
      return;
    }
    stop(); mode = p; joined = false; paused = false;
    if (p === "live") {
      stage.innerHTML = '<div class="ev-live"><p class="ev-badge live">配信中</p><p>いま、みんなで同じところを聞いています。押すと、いまの場面から音声が出ます。</p>' +
        '<p><button class="btn gold big" type="button" data-act="join">参加する（音声が出ます）</button></p></div>';
    } else {
      stage.innerHTML = '<div class="ev-live"><p class="ev-badge">見逃し配信</p><p>この回の配信は終わりました。最初から見られます（約' + Math.ceil(acc / 60) + "分）。</p>" +
        '<p><button class="btn gold big" type="button" data-act="from0">最初から見る</button> <button class="btn" type="button" data-act="quiz">確かめの3問へ</button></p></div>';
      nextSignup();
    }
  }

  function player(live) {
    stage.innerHTML = '<div class="ev-player"><div class="ev-screen"></div><div class="ev-bar"><i></i></div><div class="ev-ctl">' +
      (live ? '<span class="ev-badge live">配信中</span>' : '<button type="button" data-act="prev">前へ</button><button type="button" data-act="pause">一時停止</button><button type="button" data-act="next">次へ</button>') +
      '<button type="button" data-act="mute">音を消す</button></div></div>';
  }

  stage.addEventListener("click", function (e) {
    var a = e.target.closest("[data-act]"); if (!a) return;
    var act = a.getAttribute("data-act");
    if (act === "join") {
      if (phase() !== "live") return render();
      joined = true; player(true);
      var off = (Date.now() - T0) / 1000, i = 0;
      while (i + 1 < at.length && at[i + 1] <= off) i++;
      play(i, off - at[i]);
    } else if (act === "from0") { player(false); play(0, 0); }
    else if (act === "quiz") { showQuiz(); $("#ev-quiz").scrollIntoView({behavior: "smooth"}); }
    else if (act === "prev") { paused = false; play(Math.max(0, cur - 1), 0); $('[data-act="pause"]', stage).textContent = "一時停止"; }
    else if (act === "next") { paused = false; play(cur + 1, 0); var pb = $('[data-act="pause"]', stage); if (pb) pb.textContent = "一時停止"; }
    else if (act === "pause") {
      if (!paused) { paused = true; if (audio) audio.pause(); else { clearTimeout(timer); } a.textContent = "続ける"; }
      else { paused = false; a.textContent = "一時停止"; if (audio) audio.play(); else play(cur, 0); }
    } else if (act === "mute") {
      muted = !muted;
      if (audio) audio.muted = muted;
      a.textContent = muted ? "音を出す" : "音を消す";
    }
  });

  // 確かめの3問
  function showQuiz() {
    var q = $("#ev-quiz"); if (!q || !EV.quiz || !EV.quiz.length || !q.hidden) return;
    q.hidden = false;
    q.innerHTML = "<h2>確かめの" + EV.quiz.length + "問</h2>" + EV.quiz.map(function (x, k) {
      return '<div class="ev-q" data-k="' + k + '"><p class="ev-qq">Q' + (k + 1) + "　" + esc(x.q) + "</p>" +
        x.choices.map(function (c, j) { return '<button type="button" data-j="' + j + '">' + esc(c) + "</button>"; }).join("") + '<p class="ev-exp" hidden></p></div>';
    }).join("");
    q.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-j]"); if (!b) return;
      var box = b.closest(".ev-q"), x = EV.quiz[+box.getAttribute("data-k")], j = +b.getAttribute("data-j");
      Array.prototype.forEach.call(box.querySelectorAll("button"), function (y, n) { y.disabled = true; if (n === x.a) y.classList.add("ok"); });
      if (j !== x.a) b.classList.add("ng");
      var ex = $(".ev-exp", box); ex.hidden = false; ex.textContent = (j === x.a ? "正解　" : "正解は「" + x.choices[x.a] + "」　") + x.exp;
    });
  }

  // 終わった回のページでは、申し込みの欄を次の回のものにする
  function nextSignup() {
    var slot = $("#ev-signup-slot"), box = slot && $(".ev-signup", slot), n = EV.next_session;
    if (!box || box.getAttribute("data-session") !== EV.id) return;
    if (!n) { slot.hidden = true; return; }
    box.setAttribute("data-session", n.id);
    $("h2", box).textContent = "次回に申し込む（無料）";
    var p = $("p", box); p.innerHTML = "次回は " + esc(n.when) + "「" + esc(n.title) + "」です。前日と当日に、会場のリンクをお送りします。";
    var ic = box.querySelector('a[download]'); if (ic) ic.setAttribute("href", root + "events/" + n.id + "/event.ics");
  }

  render();
  setInterval(function () {
    var p = phase();
    if (p === "before") return render();
    if (p !== mode && !(joined && p === "after")) render();
  }, 1000);
})();
