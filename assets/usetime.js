// 衛星データの使いどきカレンダー（articles/calendar/。2026-12-16 佐藤さんの決定）
// いちばん上に年（その年を自動で）と1〜12月のタブ、その下に業界のタブ。選ぶと、その業界の使い道がカードで出る。
// PC で年を選んだときは、業界別・使い道別を切り替えられる表を出す。色は衛星の種類（site.css の .f-eo など）。
// 中身は window.USETIME（scripts/usetime.py が data/usage-calendar.json から入れる）
(function () {
  var C = window.USETIME;
  if (!C) return;
  var root = document.body.getAttribute("data-root") || "../../";
  var elM = document.getElementById("ut-m"), elI = document.getElementById("ut-i"), out = document.getElementById("ut-out");
  // 日本の時刻での年と月
  var parts = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric" }).formatToParts(new Date());
  var YEAR = +parts.find(function (p) { return p.type === "year"; }).value;
  var NOW = +parts.find(function (p) { return p.type === "month"; }).value;
  var LB = { m: "主に使う時期", p: "準備・使い始め", e: "起きたら使う" };
  var inds = C.industries && C.industries.length ? C.industries : uniq(C.items.map(function (d) { return d.industry; }));
  var uses = C.uses && C.uses.length ? C.uses : uniq(C.items.map(function (d) { return d.use; }));
  var pc = window.matchMedia("(min-width: 861px)");
  var q = new URLSearchParams(location.search);
  var sel = { m: q.has("m") ? +q.get("m") || 0 : 0, i: q.get("i") || (pc.matches ? "" : inds[0]), v: q.get("v") === "use" ? "use" : "ind" };

  function uniq(a) { return a.filter(function (x, k) { return x && a.indexOf(x) === k; }); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function st(d, m) { return (d.main || []).indexOf(m) >= 0 ? "m" : (d.event || []).indexOf(m) >= 0 ? "e" : (d.prep || []).indexOf(m) >= 0 ? "p" : ""; }
  function rng(ms) {
    if (!ms || !ms.length) return "";
    if (ms.length === 12) return "1年じゅう";
    var s = ms.slice().sort(function (a, b) { return a - b; });
    for (var k = 0; k < s.length; k++) {
      var w = s.slice(k).concat(s.slice(0, k));
      if (w.every(function (v, i) { return i === w.length - 1 || v % 12 + 1 === w[i + 1]; }))
        return w.length === 1 ? w[0] + "月" : w[0] + "〜" + w[w.length - 1] + "月";
    }
    return s.map(function (v) { return v + "月"; }).join("・");
  }
  function inMonth(d) { return !sel.m || !!st(d, sel.m); }
  function href(d) { return d.case ? root + String(d.case).replace(/^\/+/, "") : ""; }

  function card(d) {
    var s = sel.m ? st(d, sel.m) : "";
    var w = s ? '<span class="ut-st ' + s + '">' + sel.m + "月は" + LB[s] + "</span>"
      : (d.main && d.main.length ? "<b>" + rng(d.main) + "</b>" : "")
        + (d.event && d.event.length ? '<span class="ut-ev">起きたら　' + rng(d.event) + "</span>" : "")
        + (d.prep && d.prep.length ? '<span class="ut-pre">準備　' + rng(d.prep) + "</span>" : "");
    var cells = "";
    for (var m = 1; m <= 12; m++) cells += '<i class="' + st(d, m) + (sel.m === m ? " sel" : "") + '">' + m + "</i>";
    var h = href(d), tag = h ? "a" : "div";
    return "<" + tag + ' class="ut-c f-' + esc(d.field) + '"' + (h ? ' href="' + esc(h) + '"' : "") + ">"
      + '<span class="ut-k">' + esc(C.fields[d.field] || "") + (sel.i ? "" : "<span>" + esc(d.industry) + "</span>") + "</span>"
      + '<b class="ut-t">' + esc(d.title) + '</b><span class="ut-w">' + w + '</span><span class="ut-strip">' + cells + "</span>"
      + '<dl class="ut-d"><dt>使うデータ</dt><dd>' + esc(d.data) + '</dd><dt>向かない</dt><dd class="ng">' + esc(d.ng) + "</dd></dl>"
      + (h ? '<span class="ut-go">事例を読む →</span>' : "") + "</" + tag + ">";
  }

  function table(ds) {
    var gk = sel.v === "use" ? "use" : "industry", lk = sel.v === "use" ? "industry" : "use";
    var groups = (sel.v === "use" ? uses : inds).filter(function (g) { return ds.some(function (d) { return d[gk] === g; }); });
    var th = "";
    for (var m = 1; m <= 12; m++) th += '<th class="' + (m === NOW ? "now" : "") + '">' + m + "月</th>";
    var rows = "";
    groups.forEach(function (g) {
      var gs = ds.filter(function (d) { return d[gk] === g; });
      gs.forEach(function (d, k) {
        var tds = "";
        for (var m = 1; m <= 12; m++) tds += '<td class="' + st(d, m) + (m === NOW ? " now" : "") + '"><span></span></td>';
        var h = href(d), name = h ? '<a href="' + esc(h) + '">' + esc(d.title) + "</a>" : esc(d.title);
        rows += '<tr class="f-' + esc(d.field) + (k === 0 ? " first" : "") + '">'
          + (k === 0 ? '<th class="g" rowspan="' + gs.length + '">' + esc(g) + "</th>" : "")
          + '<th class="u">' + name + "<small>" + esc(d[lk]) + "</small></th>" + tds + "</tr>";
      });
    });
    return '<div class="ut-tbl-wrap"><table class="ut-tbl"><thead><tr><th>' + (sel.v === "use" ? "使い道" : "業界") + "</th><th>"
      + (sel.v === "use" ? "業界ごとの使い方" : "使い道") + "</th>" + th + "</tr></thead><tbody>" + rows + "</tbody></table></div>"
      + '<div class="ut-legend"><span><i></i>主に使う時期</span><span><i class="p"></i>準備・使い始め</span><span><i class="e"></i>災害や大雪などが起きたとき</span><span>色は衛星の種類</span></div>';
  }

  function render() {
    var mt = '<button type="button" class="ut-m yr" role="tab" aria-selected="' + (sel.m === 0) + '" data-m="0">' + YEAR + "年</button>";
    for (var m = 1; m <= 12; m++)
      mt += '<button type="button" class="ut-m" role="tab" aria-selected="' + (sel.m === m) + '" data-m="' + m + '">' + m + "月" + (m === NOW ? "<i>今月</i>" : "") + "</button>";
    elM.innerHTML = mt;
    var it = '<button type="button" class="ut-i" role="tab" aria-selected="' + (!sel.i) + '" data-i="">すべて<small>' + C.items.filter(inMonth).length + "</small></button>";
    inds.forEach(function (g) {
      var n = C.items.filter(function (d) { return d.industry === g && inMonth(d); }).length;
      it += '<button type="button" class="ut-i" role="tab" aria-selected="' + (sel.i === g) + '" data-i="' + esc(g) + '">' + esc(g) + "<small>" + n + "</small></button>";
    });
    elI.innerHTML = it;

    var ds = C.items.filter(function (d) { return (!sel.i || d.industry === sel.i) && inMonth(d); });
    var when = sel.m ? sel.m + "月" : YEAR + "年";
    var h = '<div class="ut-head"><h2>' + when + "の" + esc(sel.i || "すべての業界") + "の使い道</h2>";
    var useTable = !sel.m && pc.matches;
    if (useTable) h += '<div class="ut-seg" role="group" aria-label="並べ方"><button type="button" data-v="ind" aria-pressed="' + (sel.v === "ind") + '">業界別</button><button type="button" data-v="use" aria-pressed="' + (sel.v === "use") + '">使い道別</button></div>';
    h += '<span class="n">' + ds.length + "件</span></div>";
    var fs = uniq(ds.map(function (d) { return d.field; }));
    h += '<div class="ut-fl">' + ["eo", "gnss", "wx", "com"].filter(function (f) { return fs.indexOf(f) >= 0; }).map(function (f) {
      return '<b class="f-' + f + '">' + esc(C.fields[f]) + "</b>";
    }).join("") + "</div>";
    if (!ds.length) {
      h += '<div class="ut-empty">' + when + "に" + esc(sel.i) + "で使う例は、まだ載っていません。ほかの月や業界を選んでください。</div>";
    } else if (useTable) {
      h += table(ds);
    } else if (!sel.i) {
      var gk = pc.matches && sel.v === "use" ? "use" : "industry";
      (gk === "use" ? uses : inds).forEach(function (g) {
        var gs = ds.filter(function (d) { return d[gk] === g; });
        if (gs.length) h += '<h3 class="ut-grp">' + esc(g) + '</h3><div class="ut-cards">' + gs.map(card).join("") + "</div>";
      });
    } else {
      h += '<div class="ut-cards">' + ds.map(card).join("") + "</div>";
    }
    out.innerHTML = h;
    var on = elM.querySelector("[aria-selected=true]");
    if (on) elM.scrollLeft = on.offsetLeft - elM.clientWidth / 2 + on.offsetWidth / 2;
    var oi = elI.querySelector("[aria-selected=true]");
    if (oi) elI.scrollLeft = oi.offsetLeft - 20;
  }

  function save() {
    var p = new URLSearchParams(location.search);
    sel.m ? p.set("m", sel.m) : p.delete("m");
    sel.i ? p.set("i", sel.i) : p.delete("i");
    sel.v === "use" ? p.set("v", "use") : p.delete("v");
    var s = p.toString();
    history.replaceState(null, "", location.pathname + (s ? "?" + s : ""));
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-m],[data-i],[data-v]");
    if (!t) return;
    if (t.hasAttribute("data-m")) sel.m = +t.getAttribute("data-m");
    if (t.hasAttribute("data-i")) sel.i = t.getAttribute("data-i");
    if (t.hasAttribute("data-v")) sel.v = t.getAttribute("data-v");
    save();
    render();
  });
  if (pc.addEventListener) pc.addEventListener("change", render);
  render();
})();
