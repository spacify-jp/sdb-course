/* 月ごとの地図を見る（学習用の無料ツール・試作）。lab/no2/・lab/ocean/（scripts/maps.py。2026-12-19）
   assets/maps/<no2|chl>/YYYYMM.png（Web メルカトルの行に並べ直した、日本のまわりの画像）を地図に重ね、
   index.json の場所ごとの月の平均を折れ線のグラフにする。計算はしない。 */
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var ROOT = document.body.getAttribute("data-root") || "";
  var C = window.MAPS; if (!C) return;
  var KS = Object.keys(C.months).sort(), cur = KS.length - 1, map, over, timer = null;
  var COLS = ["#1f5f99", "#e0a21b", "#c0392b", "#2e8b57", "#7b4fa0", "#5b6b7c"];
  var on = {}; C.default.forEach(function(k){ on[k] = 1; });
  var PK = Object.keys(C.places);

  function name(k){ return +k.slice(0, 4) + "年" + +k.slice(4) + "月"; }
  function fmt(v){ return v == null ? "―" : (v < 1 ? v.toFixed(2) : v < 10 ? v.toFixed(1) : v.toFixed(0)); }

  $("mp-month").innerHTML = KS.map(function(k, i){ return '<option value="' + i + '">' + name(k) + "</option>"; }).join("");
  function show(){
    var k = KS[cur], b = C.box;
    $("mp-month").value = cur;
    if (map) {
      if (over) map.removeLayer(over);
      over = L.imageOverlay(ROOT + "assets/maps/" + C.data + "/" + k + ".png", [[b[1], b[0]], [b[3], b[2]]], {opacity: +$("mp-op").value, interactive: false}).addTo(map);
    }
    chart();
  }
  function step(d){ cur = (cur + d + KS.length) % KS.length; show(); }
  $("mp-month").addEventListener("change", function(){ cur = +this.value; show(); });
  $("mp-prev").addEventListener("click", function(){ step(-1); });
  $("mp-next").addEventListener("click", function(){ step(1); });
  $("mp-op").addEventListener("input", function(){ if (over) over.setOpacity(+this.value); });
  $("mp-play").addEventListener("click", function(){
    var b = this;
    if (timer) { clearInterval(timer); timer = null; b.textContent = "再生"; b.setAttribute("aria-pressed", "false"); return; }
    b.textContent = "止める"; b.setAttribute("aria-pressed", "true");
    timer = setInterval(function(){ step(1); }, 900);
  });

  // 場所のボタン
  $("mp-places").innerHTML = PK.map(function(k, i){
    return '<label class="mp-pl" style="--c:' + COLS[i % COLS.length] + '"><input type="checkbox" value="' + k + '"' + (on[k] ? " checked" : "") + "> " + C.places[k] + "</label>"; }).join("");
  [].forEach.call(document.querySelectorAll("#mp-places input"), function(x){ x.addEventListener("change", function(){ if (x.checked) on[x.value] = 1; else delete on[x.value]; chart(); }); });

  // 地図を押した所（ほかの町・海）。月ごとの画像の色を、色の決まり（C.ramp）で値に読み戻す。目安
  var pick = null, pin = null, IMG = {};
  var LUT = (function(){ var out = [], st = C.ramp || [];
    for (var i = 0; i < 256; i++) { var t = i / 255;
      for (var j = 0; j < st.length - 1; j++) { var a = st[j], b = st[j + 1];
        if (t >= a[0] && t <= b[0]) { var f = (t - a[0]) / (b[0] - a[0]); out.push([0, 1, 2].map(function(c){ return a[1][c] + (b[1][c] - a[1][c]) * f; })); break; } } }
    return out; })();
  var BI = {};
  function biOf(r, g, b){
    var key = r + "," + g + "," + b; if (key in BI) return BI[key];
    var bi = 0, bd = 1e9;
    LUT.forEach(function(c, i){ var d = (c[0] - r) * (c[0] - r) + (c[1] - g) * (c[1] - g) + (c[2] - b) * (c[2] - b); if (d < bd) { bd = d; bi = i; } });
    return (BI[key] = bi);
  }
  function valOf(bi){ var t = bi / 255; return C.scale === "log" ? Math.pow(10, Math.log10(0.03) + t * 3) : 10 * t * t; }   // sqrt(v/10)・対数の逆
  // 画像は色の数を減らしてあるので、その月のいちばん上（下）の色には、それより上（下）の値もまとめて入る。端の色は「以上」「以下」と出す
  function toVal(d, bi){
    var v = valOf(bi);
    if (bi === d.hi && v >= (C.scale === "log" ? 10 : 7)) return [v, "+"];
    if (C.scale === "log" && bi === d.lo && v <= 0.1) return [v, "-"];
    return [v, ""];
  }
  function my(la){ return Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)); }
  function sample(k, lat, lng, done){
    var go = function(d){
      var b = C.box, x = Math.floor((lng - b[0]) / (b[2] - b[0]) * d.w), y = Math.floor((my(b[3]) - my(lat)) / (my(b[3]) - my(b[1])) * d.h);
      if (x < 0 || y < 0 || x >= d.w || y >= d.h) return done([null, ""]);
      var o = (y * d.w + x) * 4;
      done(d.px[o + 3] === 0 ? [null, ""] : toVal(d, biOf(d.px[o], d.px[o + 1], d.px[o + 2])));
    };
    if (IMG[k]) return go(IMG[k]);
    var im = new Image();
    im.onload = function(){ var cv = document.createElement("canvas"); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
      var cx = cv.getContext("2d"); cx.drawImage(im, 0, 0);
      var px = cx.getImageData(0, 0, cv.width, cv.height).data, hi = -1, lo = 256;
      for (var i = 0; i < px.length; i += 4) if (px[i + 3] > 0) { var bi = biOf(px[i], px[i + 1], px[i + 2]); if (bi > hi) hi = bi; if (bi < lo) lo = bi; }
      IMG[k] = {w: cv.width, h: cv.height, px: px, hi: hi, lo: lo}; go(IMG[k]); };
    im.onerror = function(){ done([null, ""]); };
    im.src = ROOT + "assets/maps/" + C.data + "/" + k + ".png";
  }
  function pickAt(lat, lng){
    var b = C.box; if (lng < b[0] || lng > b[2] || lat < b[1] || lat > b[3]) return;
    var p = {lat: lat, lng: lng, v: {}, e: {}, left: KS.length};
    pick = p;
    if (map) { if (pin) map.removeLayer(pin); pin = L.circleMarker([lat, lng], {radius: 7, color: "#12314f", weight: 2, fillColor: "#ffffff", fillOpacity: 0.9}).addTo(map); }
    $("mp-chart").setAttribute("aria-busy", "true");
    KS.forEach(function(k){ sample(k, lat, lng, function(r){ if (pick !== p) return; p.v[k] = r[0]; p.e[k] = r[1]; if (--p.left === 0) { $("mp-chart").removeAttribute("aria-busy"); chart(); } }); });
  }
  function pickName(){ return "押した所（北緯" + pick.lat.toFixed(2) + "度・東経" + pick.lng.toFixed(2) + "度）"; }
  function fmtP(k){ var v = pick.v[k], e = pick.e[k]; return v == null ? "―" : e === "+" ? "約" + fmt(v) + "以上" : e === "-" ? "約" + fmt(v) + "以下" : "約" + fmt(v); }

  function chart(){
    var W = 720, H = 260, pl = 46, pr = 10, pt = 10, pb = 30, mx = 0;
    PK.forEach(function(p){ if (!on[p]) return; KS.forEach(function(k){ var v = C.months[k][p]; if (v != null && v > mx) mx = v; }); });
    if (pick && !pick.left) KS.forEach(function(k){ var v = pick.v[k]; if (v != null && v > mx) mx = v; });
    mx = mx > 0 ? Math.ceil(mx * 1.1 * 10) / 10 : 1;
    var LOG = !!C.log, lo = 0.03, hi = 30;   // 海の色は、湾と沖で100倍以上ちがうので、目盛りを対数にする
    var X = function(i){ return pl + i / Math.max(1, KS.length - 1) * (W - pl - pr); };
    var Y = LOG ? function(v){ v = Math.max(lo, Math.min(hi, v)); return pt + (1 - (Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))) * (H - pt - pb); }
                : function(v){ return pt + (1 - v / mx) * (H - pt - pb); };
    var s = '<svg class="lb-chart mp-chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="場所ごとの月の平均の移り変わり">';
    var ticks = LOG ? [0.03, 0.1, 0.3, 1, 3, 10, 30] : [0, 1, 2, 3, 4].map(function(g){ return mx * g / 4; });
    ticks.forEach(function(v){ s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#e3e8ee"/><text x="' + (pl - 6) + '" y="' + (Y(v) + 4) + '" font-size="11" text-anchor="end" fill="#5b6b7c">' + fmt(v) + "</text>"; });
    KS.forEach(function(k, i){ if (k.slice(4) === "01") s += '<line x1="' + X(i) + '" x2="' + X(i) + '" y1="' + pt + '" y2="' + (H - pb) + '" stroke="#eef1f4"/><text x="' + (X(i) + 3) + '" y="' + (H - 10) + '" font-size="11" fill="#5b6b7c">' + k.slice(0, 4) + "</text>"; });
    s += '<line x1="' + X(cur) + '" x2="' + X(cur) + '" y1="' + pt + '" y2="' + (H - pb) + '" stroke="#e0a21b" stroke-width="2"/>';
    PK.forEach(function(p, j){
      if (!on[p]) return; var d = "", pen = false;
      KS.forEach(function(k, i){ var v = C.months[k][p]; if (v == null) { pen = false; return; } d += (pen ? "L" : "M") + X(i).toFixed(1) + "," + Y(v).toFixed(1); pen = true; });
      s += '<path d="' + d + '" fill="none" stroke="' + COLS[j % COLS.length] + '" stroke-width="2"/>';
    });
    if (pick && !pick.left) {
      var d2 = "", pen2 = false;
      KS.forEach(function(k, i){ var v = pick.v[k]; if (v == null) { pen2 = false; return; } d2 += (pen2 ? "L" : "M") + X(i).toFixed(1) + "," + Y(v).toFixed(1); pen2 = true; });
      s += '<path d="' + d2 + '" fill="none" stroke="#12314f" stroke-width="2" stroke-dasharray="5 3"/>';
    }
    s += "</svg>";
    var k = KS[cur], vals = PK.filter(function(p){ return on[p]; }).map(function(p){ return C.places[p] + " " + fmt(C.months[k][p]); });
    if (pick && !pick.left) vals.push(pickName() + " " + fmtP(k));
    $("mp-chart").innerHTML = '<p class="lb-cap">縦の目盛り ' + C.unit + (LOG ? "（対数）" : "") + "</p>" + s + '<p class="lb-cap">' + name(k) + (C.sat[k] ? "（" + C.sat[k] + "）" : "") + "　" + vals.join("　") + "（" + C.unit + "）" + (pick && !pick.left ? "。点線は押した所" : "") + "</p>";
    var q = "衛星データの学習用ツールで、" + C.ai + "を見ました。" + name(k) + "の値は " + vals.join("、") + "（" + C.unit + "）でした。この移り変わりから読み取れること、季節や社会の動きとの関係、数字を受け止めるときの注意点を教えてください。";
    $("mp-ai").href = ROOT + "ai/?q=" + encodeURIComponent(q);
  }

  function init(){
    if (window.L) {
      var b = C.box;
      map = L.map("mp-map").fitBounds([[b[1] + 4, b[0] + 4], [b[3] - 2, b[2] - 2]]);
      var att = '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>';
      L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png", {maxZoom: 10, minZoom: 4, attribution: att}).addTo(map);
      L.control.scale({imperial: false}).addTo(map);
      map.on("click", function(e){ pickAt(e.latlng.lat, e.latlng.lng); });
    }
    show();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
