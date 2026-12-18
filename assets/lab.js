/* 解析のツール（学習用の無料ツール・試作）の共通の画面。lab/veg/・lab/burn/・lab/water/・lab/ash/・lab/landcover/（scripts/lab.py。2026-12-19）
   範囲を囲み、前と後の時期を選ぶと、Microsoft Planetary Computer（アカウント不要）の画像を範囲だけ受け取り、このブラウザの中で計算する。
   - Sentinel-2 L2A の道具（veg・burn・water）は、選んだ月の雲の少ない日を3日まで重ね、SCL で雲・影を除いた画素から指数を計算する
   - 土地の使われ方（landcover）は、Impact Observatory・Esri の年ごとの土地被覆の地図（io-lulc-annual-v02、CC BY 4.0）を切り出して面積を数える
   道具ごとの違いは下の TOOLS。ページの文と例は scripts/lab.py の TOOLS。 */
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var ROOT = document.body.getAttribute("data-root") || "";
  var STAC = "https://planetarycomputer.microsoft.com/api/stac/v1/search";
  var DATA = "https://planetarycomputer.microsoft.com/api/data/v1/item/bbox/";
  var CFG = window.LAB || {}, EX = CFG.example;
  var MAX_KM2 = 100, MIN_KM2 = 1, MAX_PX = 1000, DATES_PER = 3;

  function fmt(n, d){ return Number(n).toLocaleString("ja-JP", {maximumFractionDigits: d || 0, minimumFractionDigits: d || 0}); }
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]; }); }
  function km2(b){ var lat = (b[1] + b[3]) / 2 * Math.PI / 180; return Math.abs((b[2] - b[0]) * 111.32 * Math.cos(lat) * (b[3] - b[1]) * 110.574); }
  function ymd(d){ return +d.slice(0, 4) + "年" + +d.slice(5, 7) + "月" + +d.slice(8, 10) + "日"; }
  function md(d){ return +d.slice(5, 7) + "月" + +d.slice(8, 10) + "日"; }
  function nd(a, b){ return a + b !== 0 ? (a - b) / (a + b) : NaN; }
  function lerp(c0, c1, t){ return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t]; }
  function ramp(stops, v){   // stops = [[値, [r,g,b]], …]（値は小さい順）
    if (v <= stops[0][0]) return stops[0][1];
    for (var k = 1; k < stops.length; k++) if (v <= stops[k][0]) return lerp(stops[k - 1][1], stops[k][1], (v - stops[k - 1][0]) / (stops[k][0] - stops[k - 1][0]));
    return stops[stops.length - 1][1];
  }
  var NDVI_RAMP = [[-0.1, [150, 110, 70]], [0.2, [225, 205, 140]], [0.5, [140, 200, 90]], [0.85, [20, 110, 40]]];

  // ---- 道具ごとの決まり ----
  var LC = {1: ["水", [65, 155, 223]], 2: ["森林", [57, 125, 73]], 4: ["水辺の植物", [122, 135, 198]], 5: ["畑・田", [228, 150, 53]], 7: ["建物・市街地", [196, 40, 27]],
            8: ["裸地", [165, 155, 143]], 9: ["雪・氷", [168, 235, 255]], 10: ["雲（判別できず）", [97, 97, 97]], 11: ["草地・低木", [200, 195, 140]]};
  var TOOLS = {
    veg: {
      bands: ["B04", "B08"], clear: {4: 1, 5: 1, 6: 1, 7: 1},
      index: function(g, i){ return nd(g.B08[i], g.B04[i]); },
      layers: [["after", "後の時期の NDVI"], ["diff", "前から後への変化"], ["before", "前の時期の NDVI"]],
      color: function(R, kind, i){
        if (kind === "diff") { var a = R.A.idx[i], b = R.B.idx[i]; if (isNaN(a) || isNaN(b)) return null; var d = b - a;
          if (d <= -0.15) return [210, 60, 50, Math.min(230, 120 + (-d) * 300)]; if (d >= 0.15) return [30, 150, 70, Math.min(230, 120 + d * 300)]; return null; }
        var v = (kind === "after" ? R.B : R.A).idx[i]; if (isNaN(v)) return null; var c = ramp(NDVI_RAMP, v); return [c[0], c[1], c[2], 210];
      },
      legend: '<i style="background:linear-gradient(90deg,#966e46,#e1cd8c,#8cc85a,#146e28)" class="lg-wide"></i>NDVI（左ほど植物が少なく、右ほど多い）　<i style="background:#d23c32"></i>前より大きく下がった所　<i style="background:#1e9646"></i>前より大きく上がった所（差が0.15以上）',
      stats: function(R){
        var n = R.W * R.H, cls = [[0, 0], [0, 0], [0, 0]], sa = 0, sb = 0, na = 0, nb = 0, dn = 0, up = 0;
        for (var i = 0; i < n; i++) { var a = R.A.idx[i], b = R.B.idx[i];
          if (!isNaN(a)) { sa += a; na++; cls[a < 0.2 ? 0 : a < 0.5 ? 1 : 2][0]++; }
          if (!isNaN(b)) { sb += b; nb++; cls[b < 0.2 ? 0 : b < 0.5 ? 1 : 2][1]++; }
          if (!isNaN(a) && !isNaN(b)) { if (b - a <= -0.3) dn++; else if (b - a >= 0.3) up++; } }
        var ha = R.pxArea / 1e4, names = ["ほとんど植物がない（0.2未満）", "まばら（0.2〜0.5）", "多い（0.5以上）"];
        return {
          lead: "<p><b>植物の多さを表す NDVI の平均は、前の時期 " + fmt(sa / na, 2) + "、後の時期 " + fmt(sb / nb, 2) + "</b>でした。前より大きく（0.3以上）下がった所は約" + fmt(dn * ha, 1) + " ha、大きく上がった所は約" + fmt(up * ha, 1) + " ha です。</p>",
          table: "<caption>NDVI の区分ごとの面積（雲などで見えない所は数えない）</caption><tr><th></th><th>前の時期</th><th>後の時期</th></tr>" + names.map(function(t, k){
            return "<tr><th>" + t + "</th><td>約" + fmt(cls[k][0] * ha, 1) + " ha</td><td>約" + fmt(cls[k][1] * ha, 1) + " ha</td></tr>"; }).join(""),
          ai: "NDVI の平均は前の時期 " + fmt(sa / na, 2) + "、後の時期 " + fmt(sb / nb, 2) + "、大きく下がった所は約" + fmt(dn * ha, 1) + " ha、大きく上がった所は約" + fmt(up * ha, 1) + " ha でした。",
          png: "NDVI　平均 " + fmt(sa / na, 2) + " → " + fmt(sb / nb, 2)
        };
      }
    },
    burn: {
      bands: ["B08", "B12"], clear: {4: 1, 5: 1, 6: 1, 7: 1},
      index: function(g, i){ return nd(g.B08[i], g.B12[i]); },   // NBR
      layers: [["diff", "焼け跡・伐採の強さ（dNBR）"], ["after", "後の時期の NBR"], ["before", "前の時期の NBR"]],
      cls: [[0.10, "弱い（0.10〜0.27）", [250, 220, 90]], [0.27, "中くらい（0.27〜0.44）", [245, 150, 50]], [0.44, "やや強い（0.44〜0.66）", [220, 60, 40]], [0.66, "強い（0.66以上）", [120, 20, 30]]],
      color: function(R, kind, i){
        if (kind === "diff") { var a = R.A.idx[i], b = R.B.idx[i]; if (isNaN(a) || isNaN(b)) return null; var d = a - b, c = null;
          this.cls.forEach(function(k){ if (d >= k[0]) c = k[2]; }); return c ? [c[0], c[1], c[2], 215] : null; }
        var v = (kind === "after" ? R.B : R.A).idx[i]; if (isNaN(v)) return null; var c2 = ramp([[-0.5, [90, 30, 20]], [0, [225, 205, 140]], [0.6, [20, 110, 40]]], v); return [c2[0], c2[1], c2[2], 210];
      },
      legend: '<i style="background:#fadc5a"></i>弱い　<i style="background:#f59632"></i>中くらい　<i style="background:#dc3c28"></i>やや強い　<i style="background:#78141e"></i>強い（dNBR＝前の NBR − 後の NBR）',
      stats: function(R){
        var n = R.W * R.H, cnt = [0, 0, 0, 0], ha = R.pxArea / 1e4, t = this.cls;
        for (var i = 0; i < n; i++) { var a = R.A.idx[i], b = R.B.idx[i]; if (isNaN(a) || isNaN(b)) continue; var d = a - b;
          for (var k = t.length - 1; k >= 0; k--) if (d >= t[k][0]) { cnt[k]++; break; } }
        var mid = (cnt[1] + cnt[2] + cnt[3]) * ha;
        return {
          lead: "<p><b>焼け跡や伐採のように、植物が大きく減った（dNBR 0.27以上の）所は、約" + fmt(mid, 1) + " ha（約" + fmt(mid / 100, 2) + " km²）</b>でした。弱い変化（0.10〜0.27）を含めると約" + fmt((cnt[0] * ha) + mid, 1) + " ha です。</p>",
          table: "<caption>変化の強さごとの面積</caption><tr><th>dNBR</th><th>面積</th></tr>" + t.map(function(k, j){ return "<tr><th>" + k[1] + "</th><td>約" + fmt(cnt[j] * ha, 1) + " ha</td></tr>"; }).join(""),
          ai: "dNBR 0.27以上の所は約" + fmt(mid, 1) + " ha、0.10以上では約" + fmt(cnt[0] * ha + mid, 1) + " ha でした。",
          png: "焼け跡・伐採の候補（dNBR 0.27以上）約" + fmt(mid, 1) + " ha"
        };
      }
    },
    water: {
      bands: ["B03", "B08", "B11"], clear: {4: 1, 5: 1, 6: 1, 7: 1, 11: 1},
      // 水は NDWI（緑と近赤外）> 0 かつ短波長赤外 < 0.08（黒い火山の砂・影との取り違えを減らす）、雪は NDSI（緑と短波長赤外）> 0.4 かつ近赤外 > 0.11 か緑 > 0.15（影になった雪）、または配信元の判定（SCL）が雪。0 は どちらでもない
      index: function(g, i){ var w = nd(g.B03[i], g.B08[i]), s = nd(g.B03[i], g.B11[i]);
        if (isNaN(w) || isNaN(s)) return NaN; if (g.SCL[i] === 11 || (s > 0.4 && (g.B08[i] > 0.11 || g.B03[i] > 0.15))) return 2; if (w > 0 && g.B11[i] < 0.08) return 1; return 0; },
      layers: [["after", "後の時期の水と雪"], ["diff", "前から後への変化"], ["before", "前の時期の水と雪"]],
      color: function(R, kind, i){
        if (kind === "diff") { var a = R.A.idx[i], b = R.B.idx[i]; if (isNaN(a) || isNaN(b) || a === b) return null;
          if (b === 1) return [30, 110, 220, 220]; if (a === 1) return [240, 150, 40, 220]; if (b === 2) return [70, 200, 230, 210]; if (a === 2) return [150, 120, 200, 200]; return null; }
        var v = (kind === "after" ? R.B : R.A).idx[i]; if (v === 1) return [30, 110, 220, 220]; if (v === 2) return [70, 200, 230, 210]; return null;
      },
      legend: '<i style="background:#1e6edc"></i>水（変化では、新しく水になった所）　<i style="background:#46c8e6"></i>雪（新しく雪になった所）　<i style="background:#f09628"></i>水がなくなった所　<i style="background:#9678c8"></i>雪がなくなった所',
      stats: function(R){
        var n = R.W * R.H, c = {A: [0, 0], B: [0, 0]}, ha = R.pxArea / 1e4;
        for (var i = 0; i < n; i++) { var a = R.A.idx[i], b = R.B.idx[i]; if (a === 1) c.A[0]++; if (a === 2) c.A[1]++; if (b === 1) c.B[0]++; if (b === 2) c.B[1]++; }
        return {
          lead: "<p><b>水は 約" + fmt(c.A[0] * ha, 1) + " ha → 約" + fmt(c.B[0] * ha, 1) + " ha、雪は 約" + fmt(c.A[1] * ha, 1) + " ha → 約" + fmt(c.B[1] * ha, 1) + " ha</b>（前の時期 → 後の時期）でした。</p>",
          table: "<caption>水と雪の面積（雲などで見えない所は数えない）</caption><tr><th></th><th>前の時期</th><th>後の時期</th></tr><tr><th>水</th><td>約" + fmt(c.A[0] * ha, 1) + " ha</td><td>約" + fmt(c.B[0] * ha, 1) + " ha</td></tr><tr><th>雪</th><td>約" + fmt(c.A[1] * ha, 1) + " ha</td><td>約" + fmt(c.B[1] * ha, 1) + " ha</td></tr>",
          ai: "水は約" + fmt(c.A[0] * ha, 1) + " ha から約" + fmt(c.B[0] * ha, 1) + " ha に、雪は約" + fmt(c.A[1] * ha, 1) + " ha から約" + fmt(c.B[1] * ha, 1) + " ha になりました。",
          png: "水 " + fmt(c.A[0] * ha, 1) + " → " + fmt(c.B[0] * ha, 1) + " ha　雪 " + fmt(c.A[1] * ha, 1) + " → " + fmt(c.B[1] * ha, 1) + " ha"
        };
      }
    },
    ash: {
      // 降灰の候補は、前の NDVI が 0.3 以上（植物があった）で、後に 0.2 以上下がり、後の NDVI が 0.3 未満の所。下がり方で3つに分ける
      bands: ["B04", "B08"], clear: {4: 1, 5: 1, 6: 1, 7: 1},
      index: function(g, i){ return nd(g.B08[i], g.B04[i]); },
      layers: [["diff", "降灰の候補（NDVI の下がり方）"], ["after", "後の時期の NDVI"], ["before", "前の時期の NDVI"]],
      cls: [[0.2, "少し下がった（0.2〜0.35）", [250, 210, 120]], [0.35, "大きく下がった（0.35〜0.5）", [190, 150, 110]], [0.5, "とても大きく下がった（0.5以上）", [110, 90, 80]]],
      hit: function(R, i){ var a = R.A.idx[i], b = R.B.idx[i]; if (isNaN(a) || isNaN(b) || a < 0.3 || b >= 0.3) return -1; var d = a - b, k = -1;
        this.cls.forEach(function(c, j){ if (d >= c[0]) k = j; }); return k; },
      color: function(R, kind, i){
        if (kind === "diff") { var k = this.hit(R, i); if (k < 0) return null; var c = this.cls[k][2]; return [c[0], c[1], c[2], 225]; }
        var v = (kind === "after" ? R.B : R.A).idx[i]; if (isNaN(v)) return null; var c2 = ramp(NDVI_RAMP, v); return [c2[0], c2[1], c2[2], 210];
      },
      legend: '<i style="background:#fad278"></i>少し下がった　<i style="background:#be966e"></i>大きく下がった　<i style="background:#6e5a50"></i>とても大きく下がった（前は植物があり、後に緑が見えなくなった所）',
      stats: function(R){
        var n = R.W * R.H, cnt = [0, 0, 0], ha = R.pxArea / 1e4, t = this.cls;
        for (var i = 0; i < n; i++) { var k = this.hit(R, i); if (k >= 0) cnt[k]++; }
        var all = (cnt[0] + cnt[1] + cnt[2]) * ha, big = (cnt[1] + cnt[2]) * ha;
        return {
          lead: "<p><b>降灰で植物が覆われた可能性がある所（前は植物があり、後に NDVI が0.2以上下がった所）は、約" + fmt(all, 1) + " ha（約" + fmt(all / 100, 2) + " km²）</b>でした。そのうち大きく下がった（0.35以上の）所は約" + fmt(big, 1) + " ha です。</p>",
          table: "<caption>NDVI の下がり方ごとの面積</caption><tr><th>下がり方</th><th>面積</th></tr>" + t.map(function(k, j){ return "<tr><th>" + k[1] + "</th><td>約" + fmt(cnt[j] * ha, 1) + " ha</td></tr>"; }).join(""),
          ai: "前は植物があり、後に NDVI が0.2以上下がった所は約" + fmt(all, 1) + " ha、0.35以上下がった所は約" + fmt(big, 1) + " ha でした。",
          png: "降灰の候補（NDVI が0.2以上低下）約" + fmt(all, 1) + " ha"
        };
      }
    },
    rice: {
      // 水田の候補は、春（4〜6月）に VH がとても低く（水を張った田は電波が鏡のように反射して返らない）、
      // 夏（7月中旬〜9月中旬）に稲が育って大きく上がった所。田植えのころは、春に VH がいちばん低かった日とする
      series: true,
      layers: [["paddy", "水田の候補（田植えのころ）"], ["summer", "夏の VH（稲の育ち）"], ["early", "春の VH のいちばん低い値（水を張った田）"]],
      cls: [[0, "4月後半まで", [255, 237, 160]], [1, "5月前半", [254, 178, 76]], [2, "5月後半", [240, 59, 32]], [3, "6月前半", [158, 1, 66]], [4, "6月後半", [84, 39, 143]]],
      prep: function(R){
        var S = R.A, n = R.W * R.H, nd2 = S.dates.length, early = [], late = [];
        S.dates.forEach(function(d, k){ var m = +d.slice(5, 7), dd = +d.slice(8, 10), v = m * 100 + dd; if (v <= 630) early.push(k); if (v >= 715 && v <= 915) late.push(k); });
        var minE = new Float32Array(n).fill(NaN), maxL = new Float32Array(n).fill(NaN), when = new Int8Array(n).fill(-1), paddy = new Uint8Array(n);
        for (var i = 0; i < n; i++) {
          var mn = Infinity, kk = -1, mx = -Infinity;
          early.forEach(function(k){ var v = S.stack[k][i]; if (v < mn) { mn = v; kk = k; } });
          late.forEach(function(k){ var v = S.stack[k][i]; if (v > mx) mx = v; });
          if (kk < 0 || mx === -Infinity) continue;
          minE[i] = mn; maxL[i] = mx;
          if (mn <= -20 && mx >= -19 && mx - mn >= 5) {
            paddy[i] = 1; var d = S.dates[kk], m = +d.slice(5, 7), dd = +d.slice(8, 10);
            when[i] = m <= 4 ? 0 : m === 5 ? (dd <= 15 ? 1 : 2) : (dd <= 15 ? 3 : 4);
          }
        }
        R.rice = {minE: minE, maxL: maxL, when: when, paddy: paddy, early: early, late: late};
      },
      color: function(R, kind, i){
        var Q = R.rice;
        if (kind === "paddy") { var w = Q.when[i]; if (w < 0) return null; var c = this.cls[w][2]; return [c[0], c[1], c[2], 225]; }
        var v = kind === "summer" ? Q.maxL[i] : Q.minE[i]; if (isNaN(v)) return null;
        var c2 = ramp([[-28, [8, 29, 88]], [-22, [65, 182, 196]], [-17, [199, 233, 180]], [-12, [255, 255, 217]]], v); return [c2[0], c2[1], c2[2], 210];
      },
      legend: '<i style="background:#ffeda0"></i>4月後半まで　<i style="background:#feb24c"></i>5月前半　<i style="background:#f03b20"></i>5月後半　<i style="background:#9e0142"></i>6月前半　<i style="background:#54278f"></i>6月後半（水田の候補を、田植えのころ〔春に VH がいちばん低かった日〕で色分け）。VH の地図は、青いほど低い（水面）、黄色いほど高い（植物が茂る）',
      stats: function(R){
        var Q = R.rice, S = R.A, n = R.W * R.H, ha = R.pxArea / 1e4, cnt = [0, 0, 0, 0, 0], tot = 0, land = 0;
        var mp = S.dates.map(function(){ return [0, 0]; }), mo = S.dates.map(function(){ return [0, 0]; });
        for (var i = 0; i < n; i++) {
          if (isNaN(Q.minE[i])) continue; land++;
          var P = Q.paddy[i]; if (P) { cnt[Q.when[i]]++; tot++; }
          for (var k = 0; k < S.dates.length; k++) { var v = S.stack[k][i]; if (isNaN(v)) continue; var t = P ? mp[k] : mo[k]; t[0] += v; t[1]++; }
        }
        var top = cnt.indexOf(Math.max.apply(null, cnt)), cls = this.cls;
        // 水田の候補とそれ以外の、日ごとの VH の平均のグラフ（SVG）
        var Wg = 640, Hg = 220, pl = 44, pb = 28, y0 = -28, y1 = -10;
        function X(k){ var d = S.dates[k], t = (Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(+d.slice(0, 4), 3, 1)) / 864e5; return pl + t / 183 * (Wg - pl - 8); }
        function Y(v){ return 8 + (y1 - Math.max(y0, Math.min(y1, v))) / (y1 - y0) * (Hg - pb - 8); }
        function line(a, col){ var pts = []; a.forEach(function(t, k){ if (t[1]) pts.push(X(k).toFixed(1) + "," + Y(t[0] / t[1]).toFixed(1)); });
          return '<polyline fill="none" stroke="' + col + '" stroke-width="2.5" points="' + pts.join(" ") + '"/>' + pts.map(function(p){ var q = p.split(","); return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="3" fill="' + col + '"/>'; }).join(""); }
        var g = '<svg class="lb-chart" viewBox="0 0 ' + Wg + " " + Hg + '" role="img" aria-label="水田の候補とそれ以外の、VH の平均の移り変わり">';
        for (var v = y0; v <= y1; v += 3) g += '<line x1="' + pl + '" x2="' + (Wg - 8) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#e3e8ee"/><text x="' + (pl - 6) + '" y="' + (Y(v) + 4) + '" font-size="11" text-anchor="end" fill="#5b6b7c">' + v + "</text>";
        ["4月", "5月", "6月", "7月", "8月", "9月"].forEach(function(t, m){ var x = pl + (Date.UTC(2001, 3 + m, 1) - Date.UTC(2001, 3, 1)) / 864e5 / 183 * (Wg - pl - 8); g += '<text x="' + (x + 2) + '" y="' + (Hg - 8) + '" font-size="11" fill="#5b6b7c">' + t + "</text>"; });
        g += line(mo, "#9aa7b4") + line(mp, "#1f5f99") + '<text x="' + (pl + 6) + '" y="20" font-size="12" fill="#1f5f99">水田の候補</text><text x="' + (pl + 90) + '" y="20" font-size="12" fill="#7d8a97">それ以外</text><text x="4" y="12" font-size="11" fill="#5b6b7c">dB</text></svg>';
        return {
          lead: "<p><b>水田の候補（春に水を張り、夏に稲が育ったように見える所）は、約" + fmt(tot * ha, 1) + " ha（見えた範囲の約" + fmt(land ? tot / land * 100 : 0) + "%）</b>でした。" + (tot ? "田植えのころは「" + cls[top][1] + "」がいちばん多く見えます。" : "") + "</p>"
            + '<p class="lb-cap">VH の平均の移り変わり（dB。水を張ると下がり、稲が育つと上がる）</p>' + g,
          table: "<caption>田植えのころ（春に VH がいちばん低かった日）ごとの面積</caption><tr><th>田植えのころ</th><th>面積</th></tr>" + cls.map(function(c, j){ return "<tr><th>" + c[1] + "</th><td>約" + fmt(cnt[j] * ha, 1) + " ha</td></tr>"; }).join(""),
          ai: "水田の候補は約" + fmt(tot * ha, 1) + " ha で、田植えのころは" + (tot ? "「" + cls[top][1] + "」" : "（候補なし）") + "がいちばん多く見えました。",
          png: "水田の候補 約" + fmt(tot * ha, 1) + " ha（色は田植えのころ）"
        };
      }
    },
    landcover: {
      lc: true,
      layers: [["after", "後の年の土地被覆"], ["diff", "変わった所（後の年の区分の色）"], ["before", "前の年の土地被覆"]],
      color: function(R, kind, i){
        var a = R.A.idx[i], b = R.B.idx[i], v = kind === "before" ? a : b;
        if (kind === "diff" && (a === b || !a || !b)) return null;
        var c = LC[v]; return c ? [c[1][0], c[1][1], c[1][2], kind === "diff" ? 235 : 200] : null;
      },
      legend: Object.keys(LC).map(function(k){ var c = LC[k][1]; return '<i style="background:rgb(' + c.join(",") + ')"></i>' + LC[k][0]; }).join("　"),
      stats: function(R){
        var n = R.W * R.H, ha = R.pxArea / 1e4, A = {}, B = {}, ch = {};
        for (var i = 0; i < n; i++) { var a = R.A.idx[i], b = R.B.idx[i]; if (a) A[a] = (A[a] || 0) + 1; if (b) B[b] = (B[b] || 0) + 1;
          if (a && b && a !== b) { var k = a + ">" + b; ch[k] = (ch[k] || 0) + 1; } }
        var rows = Object.keys(LC).filter(function(k){ return A[k] || B[k]; }).map(function(k){ var d = ((B[k] || 0) - (A[k] || 0)) * ha;
          return "<tr><th><i class=\"lc-dot\" style=\"background:rgb(" + LC[k][1].join(",") + ")\"></i>" + LC[k][0] + "</th><td>約" + fmt((A[k] || 0) * ha, 1) + " ha</td><td>約" + fmt((B[k] || 0) * ha, 1) + " ha</td><td>" + (d >= 0 ? "＋" : "−") + fmt(Math.abs(d), 1) + " ha</td></tr>"; });
        var top = Object.keys(ch).sort(function(x, y){ return ch[y] - ch[x]; }).slice(0, 3).map(function(k){ var p = k.split(">");
          return LC[p[0]][0] + "から" + LC[p[1]][0] + "へ約" + fmt(ch[k] * ha, 1) + " ha"; });
        var b7 = ((B[7] || 0) - (A[7] || 0)) * ha;
        return {
          lead: "<p><b>建物・市街地は " + R.y[0] + "年の約" + fmt((A[7] || 0) * ha, 1) + " ha から、" + R.y[1] + "年は約" + fmt((B[7] || 0) * ha, 1) + " ha</b>（" + (b7 >= 0 ? "＋" : "−") + fmt(Math.abs(b7), 1) + " ha）でした。" + (top.length ? "大きな変化は、" + top.join("、") + "です。" : "") + "</p>",
          table: "<caption>区分ごとの面積</caption><tr><th></th><th>" + R.y[0] + "年</th><th>" + R.y[1] + "年</th><th>増減</th></tr>" + rows.join(""),
          ai: "建物・市街地は約" + fmt((A[7] || 0) * ha, 1) + " ha から約" + fmt((B[7] || 0) * ha, 1) + " ha になりました。大きな変化は " + (top.join("、") || "ありません") + "。",
          png: "土地被覆 " + R.y[0] + "年と" + R.y[1] + "年　建物・市街地 " + fmt((A[7] || 0) * ha, 1) + " → " + fmt((B[7] || 0) * ha, 1) + " ha"
        };
      }
    }
  };
  var T = TOOLS[CFG.tool];
  if (!T) return;

  // ---- 時期の選択 ----
  var now = new Date(), lastY = now.getUTCFullYear();
  function fillSel(id, from, to, val, suffix){ var s = $(id); if (!s) return; var h = "";
    for (var v = from; v <= to; v++) h += '<option value="' + v + '">' + v + suffix + "</option>"; s.innerHTML = h; s.value = val; s.addEventListener("change", ready); }
  if (T.series) fillSel("lb-y0", 2017, now.getUTCMonth() >= 9 ? lastY : lastY - 1, now.getUTCMonth() >= 9 ? lastY : lastY - 1, "年");
  else if (T.lc) { fillSel("lb-y0", CFG.lcFrom, CFG.lcTo, CFG.lcTo - 5, "年"); fillSel("lb-y1", CFG.lcFrom, CFG.lcTo, CFG.lcTo, "年"); }
  else { fillSel("lb-y0", 2017, lastY, lastY - 1, "年"); fillSel("lb-y1", 2017, lastY, lastY, "年"); fillSel("lb-m0", 1, 12, 5, "月"); fillSel("lb-m1", 1, 12, 8, "月"); }
  function period(k){ if (T.series) return {y: +$("lb-y0").value}; return T.lc ? {y: +$("lb-y" + k).value} : {y: +$("lb-y" + k).value, m: +$("lb-m" + k).value}; }
  function order(){ if (T.series) return true; var a = period(0), b = period(1); return T.lc ? a.y < b.y : (a.y * 12 + a.m < b.y * 12 + b.m); }
  function future(p){ return !T.lc && (p.y > lastY || (p.y === lastY && p.m > now.getUTCMonth() + 1)); }

  // ---- 範囲と地図 ----
  var bbox = null, map = null, rect = null, over = null, drawing = false, corner = null, ghost = null, run = null;
  function setBox(b, fit){
    bbox = b ? [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])] : null;
    var el = $("fl-aoi");
    if (!bbox) { el.textContent = "まだ範囲がありません。"; el.className = "fl-aoi"; }
    else { var a = km2(bbox), ok = a >= MIN_KM2 && a <= MAX_KM2;
      el.className = "fl-aoi" + (ok ? " ok" : " bad");
      el.textContent = "範囲は約" + fmt(a, a < 10 ? 1 : 0) + " km²" + (ok ? "です。" : (a > MAX_KM2 ? "で、広すぎます。" + MAX_KM2 + " km² までに囲み直してください。" : "で、狭すぎます。" + MIN_KM2 + " km² 以上に囲み直してください。"))
        + "（北緯" + bbox[1].toFixed(3) + "〜" + bbox[3].toFixed(3) + "、東経" + bbox[0].toFixed(3) + "〜" + bbox[2].toFixed(3) + "）"; }
    if (map) { if (rect) map.removeLayer(rect); rect = null;
      if (bbox) { rect = L.rectangle([[bbox[1], bbox[0]], [bbox[3], bbox[2]]], {color: "#e0a21b", weight: 3, fill: false}).addTo(map);
        if (fit) map.fitBounds(rect.getBounds(), {padding: [20, 20]}); } }
    ready();
  }
  function ready(){
    var ok = order(), fut = future(period(1));
    $("lb-perr").hidden = ok && !fut;
    $("lb-perr").textContent = !ok ? "後の時期は、前の時期より後にしてください。" : "後の時期が、まだ来ていない月です。";
    $("fl-run").disabled = !(bbox && km2(bbox) >= MIN_KM2 && km2(bbox) <= MAX_KM2 && ok && !fut);
  }
  function openMap(){
    if (map) return;
    if (!window.L) { $("fl-aoi").textContent = "地図を読み込めませんでした。「例を入れる」は使えます。"; return; }
    $("fl-map-wrap").hidden = false; $("fl-open").hidden = true;
    map = L.map("fl-map", {doubleClickZoom: false}).setView([36.2, 138.3], 5);
    var att = '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>';
    var base = L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png", {maxZoom: 18, attribution: att}).addTo(map);
    var photo = L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg", {maxZoom: 18, attribution: att});
    L.control.layers({"地図": base, "写真（日本）": photo}, null, {position: "topright"}).addTo(map);
    map.on("click", function(e){
      if (!drawing) return;
      if (!corner) { corner = e.latlng; $("fl-tip").textContent = "もう1つの角を押してください。"; return; }
      var c = corner; stopDraw(); setBox([c.lng, c.lat, e.latlng.lng, e.latlng.lat]);
    });
    map.on("mousemove", function(e){
      if (!drawing || !corner) return;
      var bd = [[corner.lat, corner.lng], [e.latlng.lat, e.latlng.lng]];
      if (ghost) ghost.setBounds(bd); else ghost = L.rectangle(bd, {color: "#1f5f99", weight: 2, dashArray: "4 6", fillOpacity: .08}).addTo(map);
    });
    if (bbox) setBox(bbox, true);
  }
  function placeMap(inResult){   // 結果が出たら、地図を結果の欄に移す（浸水域のツールと同じ）
    var w = $("fl-map-wrap"), to = inResult ? $("fl-rmap") : $("fl-s1");
    if (w.parentNode !== to) { if (inResult) to.appendChild(w); else to.insertBefore(w, $("fl-aoi")); }
    $("fl-maphere").hidden = !inResult;
    if (map) map.invalidateSize();
  }
  function stopDraw(){ drawing = false; corner = null; if (ghost) { map.removeLayer(ghost); ghost = null; }
    $("fl-draw").classList.remove("on"); $("fl-draw").setAttribute("aria-pressed", "false"); $("fl-tip").textContent = ""; map.getContainer().style.cursor = ""; }
  $("fl-open").addEventListener("click", openMap);
  $("fl-draw").addEventListener("click", function(){
    if (drawing) { stopDraw(); return; }
    drawing = true; corner = null; this.classList.add("on"); this.setAttribute("aria-pressed", "true");
    $("fl-tip").textContent = "地図の上で、四角の1つめの角を押してください。"; map.getContainer().style.cursor = "crosshair";
  });
  $("fl-example").addEventListener("click", function(){
    if (!EX) return;
    $("lb-y0").value = EX.p0[0]; if (!T.series) $("lb-y1").value = EX.p1[0];
    if (!T.lc && !T.series) { $("lb-m0").value = EX.p0[1]; $("lb-m1").value = EX.p1[1]; }
    openMap(); setBox(EX.bbox, true);
  });

  function log(t){ var li = document.createElement("li"); li.textContent = t; $("fl-log").appendChild(li); return li; }
  function fail(t){ var e = $("fl-err"); e.textContent = t; e.hidden = false; }

  // ---- 受け取り ----
  function npy(buf){
    var u8 = new Uint8Array(buf);
    if (u8[0] !== 0x93 || String.fromCharCode.apply(null, u8.subarray(1, 6)) !== "NUMPY") throw new Error("画像の形式が読めませんでした");
    var v = u8[6], hl = v === 1 ? u8[8] | (u8[9] << 8) : new DataView(buf).getUint32(8, true), st = v === 1 ? 10 : 12, off = st + hl;
    var hd = new TextDecoder().decode(u8.subarray(st, off)), raw = buf.slice(off);
    if (hd.indexOf("<u2") >= 0) return new Uint16Array(raw);
    if (hd.indexOf("|u1") >= 0) return new Uint8Array(raw);
    if (hd.indexOf("<f4") >= 0) return new Float32Array(raw);
    throw new Error("画像の形式が読めませんでした");
  }
  function crop(coll, id, assets, b, W, H){
    var u = DATA + b.map(function(x){ return x.toFixed(6); }).join(",") + "/" + W + "x" + H + ".npy?collection=" + coll + "&item=" + encodeURIComponent(id)
      + assets.map(function(a){ return "&assets=" + a; }).join("") + "&return_mask=false";
    return fetch(u).then(function(r){ if (!r.ok) throw new Error("画像を受け取れませんでした（" + r.status + "）"); return r.arrayBuffer(); }).then(npy);
  }
  function pool(tasks, k){
    var i = 0, res = new Array(tasks.length);
    function next(){ if (i >= tasks.length) return Promise.resolve(); var j = i++; return tasks[j]().then(function(v){ res[j] = v; return next(); }); }
    var ws = []; for (var w = 0; w < k; w++) ws.push(next());
    return Promise.all(ws).then(function(){ return res; });
  }
  function search(body){
    return fetch(STAC, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)})
      .then(function(r){ if (!r.ok) throw new Error("画像の検索に失敗しました（" + r.status + "）"); return r.json(); })
      .then(function(j){ return j.features || []; });
  }
  function pad(n){ return (n < 10 ? "0" : "") + n; }

  // Sentinel-2：その月の雲の少ない日を3日まで選び、晴れた画素を順に埋める
  function s2Period(p, b, W, H, li){
    var last = new Date(Date.UTC(p.y, p.m, 0)).getUTCDate();
    return search({collections: ["sentinel-2-l2a"], bbox: b, datetime: p.y + "-" + pad(p.m) + "-01T00:00:00Z/" + p.y + "-" + pad(p.m) + "-" + pad(last) + "T23:59:59Z", limit: 200, query: {"eo:cloud_cover": {lt: 80}}})
      .then(function(fs){
        var by = {};
        fs.forEach(function(f){ var d = f.properties.datetime.slice(0, 10); (by[d] = by[d] || []).push(f); });
        var days = Object.keys(by).map(function(d){ return {date: d, items: by[d], cc: by[d].reduce(function(s, f){ return s + f.properties["eo:cloud_cover"]; }, 0) / by[d].length}; })
          .sort(function(x, y){ return x.cc - y.cc; }).slice(0, DATES_PER);
        if (!days.length) throw new Error(p.y + "年" + p.m + "月は、この範囲の使える画像が見つかりませんでした。ほかの月を選んでください。");
        li.textContent = p.y + "年" + p.m + "月の画像を" + days.length + "日分（" + days.map(function(d){ return md(d.date); }).join("・") + "）受け取っています…";
        var tasks = [];
        days.forEach(function(d){ d.items.forEach(function(f){ tasks.push(function(){ return crop("sentinel-2-l2a", f.id, T.bands.concat(["SCL"]), b, W, H).then(function(a){ return {d: d.date, f: f, a: a}; }); }); }); });
        return pool(tasks, 4).then(function(rs){
          var n = W * H, g = {}, filled = new Uint8Array(n), used = {};
          T.bands.forEach(function(k){ g[k] = new Float32Array(n).fill(NaN); }); g.SCL = new Uint8Array(n);
          days.forEach(function(d){ rs.filter(function(r){ return r.d === d.date; }).forEach(function(r){
            var off = parseFloat(r.f.properties["s2:processing_baseline"] || "0") >= 4 ? 1000 : 0, a = r.a, nb = T.bands.length;
            for (var i = 0; i < n; i++) { if (filled[i]) continue; var scl = a[nb * n + i]; if (!T.clear[scl]) continue;
              var okk = true; for (var q = 0; q < nb; q++) if (!a[q * n + i]) { okk = false; break; } if (!okk) continue;
              for (var q2 = 0; q2 < nb; q2++) g[T.bands[q2]][i] = (a[q2 * n + i] - off) / 10000; g.SCL[i] = scl;
              filled[i] = 1; used[d.date] = 1; } }); });
          var idx = new Float32Array(n), cov = 0;
          for (var i = 0; i < n; i++) { idx[i] = filled[i] ? T.index(g, i) : NaN; if (filled[i]) cov++; }
          li.textContent += " 受け取りました。";
          return {idx: idx, cov: cov / n, dates: Object.keys(used).sort()};
        });
      });
  }
  // 土地被覆：その年の地図（1枚か、範囲がまたがるときは数枚）
  function lcPeriod(p, b, W, H, li){
    li.textContent = p.y + "年の土地被覆の地図を受け取っています…";
    return search({collections: ["io-lulc-annual-v02"], bbox: b, datetime: p.y + "-01-01T00:00:00Z/" + p.y + "-12-31T23:59:59Z", limit: 20}).then(function(fs){
      if (!fs.length) throw new Error(p.y + "年の地図が見つかりませんでした。");
      return pool(fs.map(function(f){ return function(){ return crop("io-lulc-annual-v02", f.id, ["data"], b, W, H); }; }), 4).then(function(as){
        var n = W * H, idx = new Uint8Array(n), cov = 0;
        for (var i = 0; i < n; i++) { for (var q = 0; q < as.length; q++) if (as[q][i]) { idx[i] = as[q][i]; break; } if (idx[i]) cov++; }
        li.textContent += " 受け取りました。";
        return {idx: idx, cov: cov / n, dates: [String(p.y)]};
      });
    });
  }

  // Sentinel-1（稲）：その年の4〜9月の画像を、いちばん多く撮っている軌道で全部受け取り、VH を dB にする（3×3 でならす）
  function s1Series(y, b, W, H, li){
    return search({collections: ["sentinel-1-rtc"], bbox: b, datetime: y + "-04-01T00:00:00Z/" + y + "-09-30T23:59:59Z", limit: 400}).then(function(fs){
      var g = {}, per = {};
      fs.forEach(function(f){ var p = f.properties, k = p.datetime.slice(0, 10) + "|" + p["sat:relative_orbit"];
        (g[k] = g[k] || {date: p.datetime.slice(0, 10), orbit: p["sat:relative_orbit"], items: []}).items.push(f); });
      Object.keys(g).forEach(function(k){ per[g[k].orbit] = (per[g[k].orbit] || 0) + 1; });
      var orb = Object.keys(per).sort(function(a, c){ return per[c] - per[a]; })[0];
      var gs = Object.keys(g).map(function(k){ return g[k]; }).filter(function(x){ return String(x.orbit) === orb; }).sort(function(a, c){ return a.date < c.date ? -1 : 1; });
      if (gs.length < 6) throw new Error(y + "年の4〜9月は、この範囲を同じ軌道から撮った画像が足りませんでした（" + gs.length + "日分）。ほかの年を選んでください。");
      li.textContent = y + "年4〜9月の画像を、軌道" + orb + "番から" + gs.length + "日分受け取っています…";
      var tasks = [];
      gs.forEach(function(x){ x.items.forEach(function(f){ tasks.push(function(){ return crop("sentinel-1-rtc", f.id, ["vh"], b, W, H).then(function(a){ return {d: x.date, a: a}; }, function(){ return {d: x.date, a: null}; }); }); }); });
      var done = 0;
      tasks = tasks.map(function(t){ return function(){ return t().then(function(v){ done++; li.textContent = y + "年4〜9月の画像を、軌道" + orb + "番から" + gs.length + "日分受け取っています…（" + done + "/" + tasks.length + "）"; return v; }); }; });
      return pool(tasks, 4).then(function(rs){
        var n = W * H, stack = [], dates = [], seen = new Uint8Array(n);
        gs.forEach(function(x){
          var lin = new Float32Array(n).fill(NaN), any = false;
          rs.forEach(function(r){ if (r.d !== x.date || !r.a) return; for (var i = 0; i < n; i++) { var v = r.a[i]; if (v > 0 && isNaN(lin[i])) { lin[i] = v; any = true; } } });
          if (!any) return;
          var out = new Float32Array(n);
          for (var yy = 0; yy < H; yy++) for (var xx = 0; xx < W; xx++) {
            var i = yy * W + xx; if (isNaN(lin[i])) { out[i] = NaN; continue; }
            var sm = 0, c = 0;
            for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var y2 = yy + dy, x2 = xx + dx; if (y2 < 0 || y2 >= H || x2 < 0 || x2 >= W) continue; var v2 = lin[y2 * W + x2]; if (!isNaN(v2)) { sm += v2; c++; } }
            out[i] = 10 * Math.log10(sm / c); seen[i] = 1;
          }
          stack.push(out); dates.push(x.date);
        });
        var cov = 0; for (var i = 0; i < n; i++) cov += seen[i];
        li.textContent = y + "年4〜9月の画像を、軌道" + orb + "番から" + dates.length + "日分受け取りました。";
        return {stack: stack, dates: dates, orbit: orb, cov: cov / n};
      });
    });
  }

  $("fl-run").addEventListener("click", function(){
    if (T.series) { runSeries.call(this); return; }
    var b = bbox.slice(), btn = this, p0 = period(0), p1 = period(1);
    var lat = (b[1] + b[3]) / 2, wm = (b[2] - b[0]) * 111320 * Math.cos(lat * Math.PI / 180), hm = (b[3] - b[1]) * 110574;
    var sc = Math.max(1, Math.max(wm, hm) / 10 / MAX_PX), W = Math.round(wm / 10 / sc), H = Math.round(hm / 10 / sc);
    btn.disabled = true; $("fl-log").innerHTML = ""; $("fl-err").hidden = true; $("fl-result").hidden = true; placeMap(false);
    var f = T.lc ? lcPeriod : s2Period;
    Promise.all([f(p0, b, W, H, log("前の時期の画像を探しています…")), f(p1, b, W, H, log("後の時期の画像を探しています…"))]).then(function(r){
      var pxArea = (b[2] - b[0]) / W * 111320 * Math.cos(lat * Math.PI / 180) * (b[3] - b[1]) / H * 110574;
      run = {b: b, W: W, H: H, p: [p0, p1], y: [p0.y, p1.y], A: r[0], B: r[1], pxArea: pxArea, res: Math.sqrt(pxArea)};
      log("計算しました。"); show();
    }).catch(function(e){ fail(e.message || "解析できませんでした。通信の状態を確かめて、もう一度お試しください。"); })
      .then(function(){ ready(); });
  });

  function runSeries(){
    var b = bbox.slice(), btn = this, p = period(0), RES = 20, MAXS = 600;
    var lat = (b[1] + b[3]) / 2, wm = (b[2] - b[0]) * 111320 * Math.cos(lat * Math.PI / 180), hm = (b[3] - b[1]) * 110574;
    var sc = Math.max(1, Math.max(wm, hm) / RES / MAXS), W = Math.round(wm / RES / sc), H = Math.round(hm / RES / sc);
    btn.disabled = true; $("fl-log").innerHTML = ""; $("fl-err").hidden = true; $("fl-result").hidden = true; placeMap(false);
    s1Series(p.y, b, W, H, log("画像を探しています…")).then(function(S){
      var pxArea = (b[2] - b[0]) / W * 111320 * Math.cos(lat * Math.PI / 180) * (b[3] - b[1]) / H * 110574;
      run = {b: b, W: W, H: H, p: [p], y: [p.y], A: S, B: S, pxArea: pxArea, res: Math.sqrt(pxArea)};
      T.prep(run); log("計算しました。"); show();
    }).catch(function(e){ fail(e.message || "解析できませんでした。通信の状態を確かめて、もう一度お試しください。"); })
      .then(function(){ ready(); });
  }

  // ---- 結果 ----
  function canvasOf(kind){
    var R = run, c = document.createElement("canvas"); c.width = R.W; c.height = R.H;
    var ctx = c.getContext("2d"), im = ctx.createImageData(R.W, R.H), d = im.data;
    for (var i = 0, n = R.W * R.H; i < n; i++) { var col = T.color(R, kind, i); if (!col) continue; var o = i * 4;
      d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = col[3]; }
    ctx.putImageData(im, 0, 0); return c;
  }
  function layerKind(){ return (document.querySelector('input[name="fl-layer"]:checked') || {}).value || T.layers[0][0]; }
  function showLayer(){
    if (!map || !run) return;
    if (over) { map.removeLayer(over); over = null; }
    var k = layerKind(); if (k === "none") return;
    over = L.imageOverlay(canvasOf(k).toDataURL(), [[run.b[1], run.b[0]], [run.b[3], run.b[2]]]).addTo(map);
  }
  $("fl-layers").innerHTML = T.layers.map(function(l, k){ return '<label><input type="radio" name="fl-layer" value="' + l[0] + '"' + (k ? "" : " checked") + "> " + l[1] + "</label>"; }).join("")
    + '<label><input type="radio" name="fl-layer" value="none"> 地図だけ</label>';
  [].forEach.call(document.querySelectorAll('input[name="fl-layer"]'), function(r){ r.addEventListener("change", showLayer); });
  $("fl-legend").innerHTML = T.legend;

  function pName(k){ var p = run.p[k] || run.p[0]; return T.lc || T.series ? p.y + "年" : p.y + "年" + p.m + "月"; }
  function show(){
    var R = run, st = T.stats(R);
    $("fl-result").hidden = false;
    $("fl-year").textContent = (T.lc ? "" : T.series ? String(R.y[0]) : R.y.filter(function(v, i, a){ return a.indexOf(v) === i; }).join(", "));
    var s = [st.lead];
    if (T.series) s.push("<p>" + R.y[0] + "年4〜9月に、軌道" + R.A.orbit + "番から撮った " + R.A.dates.length + "日分（" + R.A.dates.map(md).join("・") + "）の Sentinel-1 の VH を使いました。画素の大きさは約" + fmt(R.res) + " m 四方です。</p>");
    else if (!T.lc) s.push("<p>前の時期は " + R.A.dates.map(ymd).join("・") + "、後の時期は " + R.B.dates.map(ymd).join("・") + " の画像を使いました（雲や影の画素を除き、晴れた日から順に埋めています）。画素の大きさは約" + fmt(R.res) + " m 四方です。</p>");
    else s.push("<p>" + R.y[0] + "年と" + R.y[1] + "年の地図を比べました。画素の大きさは約" + fmt(R.res) + " m 四方です。</p>");
    var cv = Math.min(R.A.cov, R.B.cov);
    if (cv < .9) s.push('<p class="warn">囲んだ範囲の約' + fmt((1 - cv) * 100) + "%は、雲などで見えず、数えていません（前と後の見えない所の多いほう）。</p>");
    $("fl-report").innerHTML = s.join("");
    $("lb-table").innerHTML = st.table;
    var q = CFG.aiHead + "北緯" + R.b[1].toFixed(3) + "〜" + R.b[3].toFixed(3) + "、東経" + R.b[0].toFixed(3) + "〜" + R.b[2].toFixed(3) + " の範囲で、" + (T.series ? pName(0) + "の4〜9月を見ました。" : pName(0) + "と" + pName(1) + "を比べました。") + st.ai + CFG.aiTail;
    $("fl-ai").href = ROOT + "ai/?q=" + encodeURIComponent(q);
    if (!map) openMap(); placeMap(true);
    if (map) { showLayer(); map.fitBounds([[R.b[1], R.b[0]], [R.b[3], R.b[2]]], {padding: [20, 20]}); }
    $("fl-result").scrollIntoView({behavior: "smooth", block: "start"});
  }

  $("fl-png").addEventListener("click", function(){
    if (!run) return;
    var R = run, foot = 64, c = document.createElement("canvas"); c.width = Math.max(R.W, 1000); c.height = R.H + foot;
    var ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "#eef1f4"; ctx.fillRect(0, 0, R.W, R.H); ctx.drawImage(canvasOf(layerKind() === "none" ? T.layers[0][0] : layerKind()), 0, 0);
    ctx.fillStyle = "#12314f"; ctx.font = "bold 15px sans-serif";
    ctx.fillText(T.stats(R).png + "　" + (T.series ? pName(0) + "4〜9月" : pName(0) + "と" + pName(1)), 8, R.H + 24);
    ctx.font = "12px sans-serif"; ctx.fillStyle = "#5b6b7c";
    ctx.fillText("学習用の推定で、精度は確かめていません。" + CFG.credit.replace("{y}", R.y.join(", ")), 8, R.H + 48);
    var a = document.createElement("a"); a.download = CFG.tool + "-" + pName(0) + (T.series ? "" : "-" + pName(1)) + ".png"; a.href = c.toDataURL("image/png"); a.click();
  });
  ready();
})();
