/* 新しい建物・造成地を調べる（学習用の無料ツール・試作）。lab/buildings/（scripts/buildings.py。2026-12-18）
   Sentinel-2 L2A（Microsoft Planetary Computer。アカウント不要）を年ごとに2か月おきに集め、雲を除いた NDVI の最大を比べる。
   前の年の最大 > 0.5 で、後の年の最大 < 0.25 の画素の塊を、建物・造成地などの変化の候補にする。 */
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var ROOT = document.body.getAttribute("data-root") || "";
  var STAC = "https://planetarycomputer.microsoft.com/api/stac/v1/search";
  var DATA = "https://planetarycomputer.microsoft.com/api/data/v1/item/bbox/";
  var MAX_KM2 = 100, MIN_KM2 = 1, MAX_PX = 1000, GREEN = 0.5, BARE = 0.25, FIRST = 2017;
  var CLEAR = {4: 1, 5: 1, 6: 1, 7: 1};   // SCL の植生・裸地・水・分類なし（雲・影・雪・データなしは使わない）
  var EX = (window.BUILDINGS || {}).example;

  var bbox = null, map = null, rect = null, over = null, drawing = false, corner = null, ghost = null, run = null;

  function fmt(n, d){ return Number(n).toLocaleString("ja-JP", {maximumFractionDigits: d || 0, minimumFractionDigits: d || 0}); }
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]; }); }
  function km2(b){ var lat = (b[1] + b[3]) / 2 * Math.PI / 180; return Math.abs((b[2] - b[0]) * 111.32 * Math.cos(lat) * (b[3] - b[1]) * 110.574); }

  // ---- 年の選択 ----
  var last = new Date().getFullYear() - 1;
  ["bd-y0", "bd-y1"].forEach(function(id, k){
    var s = $(id), h = "";
    for (var y = FIRST; y <= last; y++) h += '<option value="' + y + '">' + y + "年</option>";
    s.innerHTML = h; s.value = k ? last : Math.max(FIRST, last - 4); s.addEventListener("change", ready);
  });

  // ---- 範囲 ----
  function setBox(b, fit){
    bbox = b ? [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])] : null;
    var el = $("fl-aoi");
    if (!bbox) { el.textContent = "まだ範囲がありません。"; el.className = "fl-aoi"; }
    else {
      var a = km2(bbox), ok = a >= MIN_KM2 && a <= MAX_KM2;
      el.className = "fl-aoi" + (ok ? " ok" : " bad");
      el.textContent = "範囲は約" + fmt(a, a < 10 ? 1 : 0) + " km²" + (ok ? "です。" : (a > MAX_KM2 ? "で、広すぎます。" + MAX_KM2 + " km² までに囲み直してください。" : "で、狭すぎます。" + MIN_KM2 + " km² 以上に囲み直してください。"))
        + "（北緯" + bbox[1].toFixed(3) + "〜" + bbox[3].toFixed(3) + "、東経" + bbox[0].toFixed(3) + "〜" + bbox[2].toFixed(3) + "）";
    }
    if (map) { if (rect) map.removeLayer(rect); rect = null;
      if (bbox) { rect = L.rectangle([[bbox[1], bbox[0]], [bbox[3], bbox[2]]], {color: "#e0a21b", weight: 3, fill: false}).addTo(map);
        if (fit) map.fitBounds(rect.getBounds(), {padding: [20, 20]}); } }
    ready();
  }
  function years(){ return [+$("bd-y0").value, +$("bd-y1").value]; }
  function ready(){
    var y = years(), ok = bbox && km2(bbox) >= MIN_KM2 && km2(bbox) <= MAX_KM2 && y[0] < y[1];
    $("fl-run").disabled = !ok;
    $("bd-yerr").hidden = y[0] < y[1];
  }
  function openMap(){
    if (map) return;
    if (!window.L) { $("fl-aoi").textContent = "地図を読み込めませんでした。「例を入れる」は使えます。"; return; }
    $("fl-map-wrap").hidden = false; $("fl-open").hidden = true;
    map = L.map("fl-map", {doubleClickZoom: false}).setView([36.2, 138.3], 5);
    L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png", {maxZoom: 18, attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>'}).addTo(map);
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
  function stopDraw(){ drawing = false; corner = null; if (ghost) { map.removeLayer(ghost); ghost = null; }
    $("fl-draw").classList.remove("on"); $("fl-draw").setAttribute("aria-pressed", "false"); $("fl-tip").textContent = ""; map.getContainer().style.cursor = ""; }
  $("fl-open").addEventListener("click", openMap);
  $("fl-draw").addEventListener("click", function(){
    if (drawing) { stopDraw(); return; }
    drawing = true; corner = null; this.classList.add("on"); this.setAttribute("aria-pressed", "true");
    $("fl-tip").textContent = "地図の上で、四角の1つめの角を押してください。"; map.getContainer().style.cursor = "crosshair";
  });
  $("fl-example").addEventListener("click", function(){
    if (!EX) return; $("bd-y0").value = EX.y0; $("bd-y1").value = EX.y1; openMap(); setBox(EX.bbox, true);
  });

  function log(t){ var li = document.createElement("li"); li.textContent = t; $("fl-log").appendChild(li); return li; }
  function fail(t){ var e = $("fl-err"); e.textContent = t; e.hidden = false; }

  // ---- 画像を探す。2か月ごとに、いちばん雲の少ない日を1つずつ ----
  function pickDates(y, b){
    var body = {collections: ["sentinel-2-l2a"], bbox: b, datetime: y + "-01-01T00:00:00Z/" + y + "-12-31T23:59:59Z", limit: 400, query: {"eo:cloud_cover": {lt: 50}}};
    return fetch(STAC, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)})
      .then(function(r){ if (!r.ok) throw new Error("画像の検索に失敗しました（" + r.status + "）"); return r.json(); })
      .then(function(j){
        var by = {};
        (j.features || []).forEach(function(f){ var d = f.properties.datetime.slice(0, 10); (by[d] = by[d] || []).push(f); });
        var pick = [];
        for (var k = 0; k < 6; k++) {
          var best = null, bc = 1e9;
          Object.keys(by).forEach(function(d){ if (Math.floor((+d.slice(5, 7) - 1) / 2) !== k) return;
            var c = by[d].reduce(function(s, f){ return s + f.properties["eo:cloud_cover"]; }, 0) / by[d].length; if (c < bc) { bc = c; best = d; } });
          if (best) pick.push({date: best, items: by[best]});
        }
        return pick;
      });
  }
  function npy(buf){
    var u8 = new Uint8Array(buf);
    if (u8[0] !== 0x93 || String.fromCharCode.apply(null, u8.subarray(1, 6)) !== "NUMPY") throw new Error("画像の形式が読めませんでした");
    var v = u8[6], hl = v === 1 ? u8[8] | (u8[9] << 8) : new DataView(buf).getUint32(8, true), st = v === 1 ? 10 : 12, off = st + hl;
    var hd = new TextDecoder().decode(u8.subarray(st, off)), raw = buf.slice(off);
    if (hd.indexOf("<u2") >= 0) return new Uint16Array(raw);
    if (hd.indexOf("<f4") >= 0) return new Float32Array(raw);
    throw new Error("画像の形式が読めませんでした");
  }
  // 1枚から、雲を除いた NDVI（使えない画素は NaN）
  function ndviOf(f, b, W, H){
    var u = DATA + b.map(function(x){ return x.toFixed(6); }).join(",") + "/" + W + "x" + H + ".npy?collection=sentinel-2-l2a&item=" + encodeURIComponent(f.id) + "&assets=B04&assets=B08&assets=SCL&return_mask=false";
    return fetch(u).then(function(r){ if (!r.ok) throw new Error("画像を受け取れませんでした（" + r.status + "）"); return r.arrayBuffer(); }).then(function(buf){
      var a = npy(buf), n = W * H, out = new Float32Array(n);
      // 2022年1月25日からの処理（baseline 04.00 以降）は、値に1000が足してある
      var off = parseFloat(f.properties["s2:processing_baseline"] || "0") >= 4 ? 1000 : 0;
      for (var i = 0; i < n; i++) {
        var r = a[i] - off, nir = a[n + i] - off, scl = a[2 * n + i];
        out[i] = CLEAR[scl] && r + nir > 0 ? (nir - r) / (nir + r) : NaN;
      }
      return out;
    });
  }
  // 少しずつ並べて受け取る（同時に4つまで）
  function pool(tasks, k, onDone){
    var i = 0, res = new Array(tasks.length);
    function next(){ if (i >= tasks.length) return Promise.resolve(); var j = i++; return tasks[j]().then(function(v){ res[j] = v; onDone(); return next(); }); }
    var ws = []; for (var w = 0; w < k; w++) ws.push(next());
    return Promise.all(ws).then(function(){ return res; });
  }
  function yearMax(y, b, W, H, li){
    return pickDates(y, b).then(function(pick){
      if (pick.length < 2) throw new Error(y + "年は晴れた画像が足りず、比べられません。ほかの年を選んでください。");
      var items = [], done = 0; pick.forEach(function(p){ items = items.concat(p.items); });
      li.textContent = y + "年の画像を" + pick.length + "日分（" + pick.map(function(p){ return +p.date.slice(5, 7) + "月" + +p.date.slice(8) + "日"; }).join("・") + "）受け取っています…";
      return pool(items.map(function(f){ return function(){ return ndviOf(f, b, W, H); }; }), 4, function(){ done++; li.setAttribute("data-n", done + "/" + items.length); }).then(function(arrs){
        var n = W * H, mx = new Float32Array(n).fill(NaN), cnt = new Uint8Array(n);
        // 同じ日のタイルは1回と数える
        var byDate = {}; items.forEach(function(f, k){ var d = f.properties.datetime.slice(0, 10); (byDate[d] = byDate[d] || []).push(arrs[k]); });
        Object.keys(byDate).forEach(function(d){ var as = byDate[d];
          for (var i = 0; i < n; i++) { var v = NaN; for (var q = 0; q < as.length; q++) if (!isNaN(as[q][i])) { v = as[q][i]; break; }
            if (!isNaN(v)) { cnt[i]++; if (isNaN(mx[i]) || v > mx[i]) mx[i] = v; } } });
        li.textContent += " 受け取りました。";
        return {max: mx, cnt: cnt, dates: pick.map(function(p){ return p.date; })};
      });
    });
  }

  $("fl-run").addEventListener("click", function(){
    var b = bbox.slice(), y = years(), btn = this;
    var lat = (b[1] + b[3]) / 2, wm = (b[2] - b[0]) * 111320 * Math.cos(lat * Math.PI / 180), hm = (b[3] - b[1]) * 110574;
    var sc = Math.max(1, Math.max(wm, hm) / 10 / MAX_PX), W = Math.round(wm / 10 / sc), H = Math.round(hm / 10 / sc);
    btn.disabled = true; $("fl-log").innerHTML = ""; $("fl-err").hidden = true; $("fl-result").hidden = true;
    var l0 = log(y[0] + "年の画像を探しています…"), l1 = log(y[1] + "年の画像を探しています…");
    Promise.all([yearMax(y[0], b, W, H, l0), yearMax(y[1], b, W, H, l1)]).then(function(r){
      var pxArea = (b[2] - b[0]) / W * 111320 * Math.cos(lat * Math.PI / 180) * (b[3] - b[1]) / H * 110574;
      run = {b: b, W: W, H: H, y: y, A: r[0], B: r[1], pxArea: pxArea, res: Math.sqrt(pxArea)};
      log("変化の候補を計算しました。");
      show();
    }).catch(function(e){ fail(e.message || "解析できませんでした。通信の状態を確かめて、もう一度お試しください。"); })
      .then(function(){ btn.disabled = false; ready(); });
  });

  // ---- 候補と塊 ----
  function blobs(minHa){
    var R = run, W = R.W, H = R.H, n = W * H, A = R.A, B = R.B;
    var c = new Uint8Array(n);
    for (var i = 0; i < n; i++) if (A.max[i] > GREEN && B.max[i] < BARE && B.cnt[i] >= 2) c[i] = 1;
    var lab = new Int32Array(n), keep = new Uint8Array(n), list = [], st = [], minPx = minHa * 1e4 / R.pxArea, id = 0;
    for (var s = 0; s < n; s++) {
      if (!c[s] || lab[s]) continue;
      id++; lab[s] = id; st.length = 0; st.push(s); var px = [], sx = 0, sy = 0;
      while (st.length) { var p = st.pop(), x = p % W, y = (p - x) / W; px.push(p); sx += x; sy += y;
        if (x > 0 && c[p - 1] && !lab[p - 1]) { lab[p - 1] = id; st.push(p - 1); }
        if (x < W - 1 && c[p + 1] && !lab[p + 1]) { lab[p + 1] = id; st.push(p + 1); }
        if (y > 0 && c[p - W] && !lab[p - W]) { lab[p - W] = id; st.push(p - W); }
        if (y < H - 1 && c[p + W] && !lab[p + W]) { lab[p + W] = id; st.push(p + W); } }
      if (px.length >= minPx) { px.forEach(function(q){ keep[q] = 1; });
        list.push({ha: px.length * R.pxArea / 1e4, lon: R.b[0] + (sx / px.length + .5) / W * (R.b[2] - R.b[0]), lat: R.b[3] - (sy / px.length + .5) / H * (R.b[3] - R.b[1])}); }
    }
    list.sort(function(p, q){ return q.ha - p.ha; });
    return {keep: keep, list: list, ha: list.reduce(function(s, p){ return s + p.ha; }, 0)};
  }
  function canvasOf(kind, keep){
    var R = run, c = document.createElement("canvas"); c.width = R.W; c.height = R.H;
    var ctx = c.getContext("2d"), im = ctx.createImageData(R.W, R.H), d = im.data;
    for (var i = 0, n = R.W * R.H; i < n; i++) { var o = i * 4;
      if (kind === "new") { if (keep[i]) { d[o] = 230; d[o + 1] = 57; d[o + 2] = 70; d[o + 3] = 220; } continue; }
      var v = (kind === "after" ? R.B : R.A).max[i]; if (isNaN(v)) continue;
      var g = Math.max(0, Math.min(255, v * 255)); d[o] = d[o + 1] = d[o + 2] = g; d[o + 3] = 235; }
    ctx.putImageData(im, 0, 0); return c;
  }
  var cur = null;
  function layerKind(){ return (document.querySelector('input[name="fl-layer"]:checked') || {}).value || "new"; }
  function showLayer(){
    if (!map || !run || !cur) return;
    if (over) { map.removeLayer(over); over = null; }
    var k = layerKind(); if (k === "none") return;
    over = L.imageOverlay(canvasOf(k, cur.keep).toDataURL(), [[run.b[1], run.b[0]], [run.b[3], run.b[2]]]).addTo(map);
  }
  [].forEach.call(document.querySelectorAll('input[name="fl-layer"]'), function(r){ r.addEventListener("change", showLayer); });

  function ymd(d){ return +d.slice(5, 7) + "月" + +d.slice(8) + "日"; }
  function show(){
    var R = run, minHa = +$("bd-min").value; cur = blobs(minHa);
    $("fl-result").hidden = false;
    $("fl-year").textContent = R.y.join(", ");
    var cov = 0, n = R.W * R.H; for (var i = 0; i < n; i++) if (R.B.cnt[i] >= 2 && !isNaN(R.A.max[i])) cov++;
    var s = [];
    s.push("<p><b>" + R.y[0] + "年には緑があり、" + R.y[1] + "年は一年中緑にならなかった所が、" + fmt(minHa, minHa < 1 ? 1 : 0) + " ha 以上の塊で" + cur.list.length + "か所、合わせて約" + fmt(cur.ha, 1) + " ha</b>ありました。建物・造成地・太陽光発電所・耕したままの畑などの候補です。</p>");
    s.push("<p>" + R.y[0] + "年は " + R.A.dates.map(ymd).join("・") + "、" + R.y[1] + "年は " + R.B.dates.map(ymd).join("・") + " の画像を使いました（雲・影を除いて、画素ごとにその年でいちばん緑の濃い値を取っています）。画素の大きさは約" + fmt(R.res) + " m 四方です。</p>");
    if (cov / n < .9) s.push('<p class="warn">囲んだ範囲の約' + fmt((1 - cov / n) * 100) + "%は、晴れた画像が足りず、調べられていません。</p>");
    $("fl-report").innerHTML = s.join("");
    $("bd-list").innerHTML = cur.list.length ? cur.list.slice(0, 8).map(function(p, k){
      return '<li><button type="button" data-k="' + k + '">約' + fmt(p.ha, 1) + " ha（北緯" + p.lat.toFixed(4) + "、東経" + p.lon.toFixed(4) + "）</button></li>"; }).join("") : "<li>選んだ大きさ以上の候補はありませんでした。</li>";
    [].forEach.call($("bd-list").querySelectorAll("button"), function(bt){ bt.onclick = function(){ var p = cur.list[+bt.getAttribute("data-k")];
      if (map) { map.setView([p.lat, p.lon], 16); $("fl-map").scrollIntoView({behavior: "smooth", block: "center"}); } }; });
    var top = cur.list.slice(0, 3).map(function(p){ return "約" + fmt(p.ha, 1) + " ha（北緯" + p.lat.toFixed(4) + "、東経" + p.lon.toFixed(4) + "）"; }).join("、");
    var q = "新しい建物・造成地を調べるツールで、" + R.y[0] + "年と" + R.y[1] + "年の Sentinel-2 を比べました。北緯" + R.b[1].toFixed(3) + "〜" + R.b[3].toFixed(3) + "、東経" + R.b[0].toFixed(3) + "〜" + R.b[2].toFixed(3) + " の範囲で、前の年は緑があり後の年は一年中緑にならなかった所が " + cur.list.length + "か所、合わせて約" + fmt(cur.ha, 1) + " ha ありました" + (top ? "（大きいものは " + top + "）" : "") + "。この結果をどう読み、建物かどうかを何で確かめればよいか教えてください。";
    $("fl-ai").href = ROOT + "ai/?q=" + encodeURIComponent(q);
    if (!map) openMap(); else { showLayer(); map.fitBounds([[R.b[1], R.b[0]], [R.b[3], R.b[2]]], {padding: [20, 20]}); }
    $("fl-result").scrollIntoView({behavior: "smooth", block: "start"});
  }
  $("bd-min").addEventListener("change", function(){ if (run) { var y = window.scrollY; show(); window.scrollTo(0, y); } });

  $("fl-png").addEventListener("click", function(){
    if (!run || !cur) return;
    var R = run, foot = 64, c = document.createElement("canvas"); c.width = Math.max(R.W, 1000); c.height = R.H + foot;
    var ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(canvasOf("after", cur.keep), 0, 0); ctx.drawImage(canvasOf("new", cur.keep), 0, 0);
    ctx.fillStyle = "#12314f"; ctx.font = "bold 15px sans-serif";
    ctx.fillText("変化の候補（赤）　" + cur.list.length + "か所・約" + fmt(cur.ha, 1) + " ha　" + R.y[0] + "年と" + R.y[1] + "年　背景は" + R.y[1] + "年の緑の濃さ", 8, R.H + 24);
    ctx.font = "12px sans-serif"; ctx.fillStyle = "#5b6b7c";
    ctx.fillText("学習用の推定で、建物かどうか・精度は確かめていません。Contains modified Copernicus Sentinel data " + R.y.join(", ") + ". via Microsoft Planetary Computer.", 8, R.H + 48);
    var a = document.createElement("a"); a.download = "change-" + R.y.join("-") + ".png"; a.href = c.toDataURL("image/png"); a.click();
  });
})();
