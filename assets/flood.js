/* 浸水域を調べる（学習用の無料ツール）。lab/flood/（scripts/flood.py。2026-12-18）
   Sentinel-1 RTC（Microsoft Planetary Computer。アカウント不要）の前後の VV を、このブラウザの中で比べる。
   手順は解析エンジニア講座 超入門の第5回と同じ（dB に直す → 5×5 のメディアン → 後で水・前は水でない画素を数える）。 */
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var ROOT = document.body.getAttribute("data-root") || "";
  var STAC = "https://planetarycomputer.microsoft.com/api/stac/v1/search";
  var DATA = "https://planetarycomputer.microsoft.com/api/data/v1/item/bbox/";
  var MAX_KM2 = 200, MIN_KM2 = 1, MAX_PX = 1200, POST_DAYS = 12, PRE_DAYS = 48, TH0 = -16;
  var EX = (window.FLOOD || {}).example, EVENTS = (window.FLOOD || {}).events || [];
  var pref = null;          // 一覧から選んだ災害（既定で比べる軌道 orbit と、見え方 see）

  var bbox = null;          // [西, 南, 東, 北]
  var map = null, rect = null, over = null, drawing = false, corner = null, ghost = null;
  var run = null;           // いま表示している解析 {pre, post, W, H, bbox, b, a, pxArea, groups}

  function fmt(n, d){ return Number(n).toLocaleString("ja-JP", {maximumFractionDigits: d || 0, minimumFractionDigits: d || 0}); }
  function dbTxt(t){ return (t < 0 ? "−" : "") + fmt(Math.abs(t), t % 1 ? 1 : 0) + " dB"; }
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]; }); }
  function km2(b){ var lat = (b[1] + b[3]) / 2 * Math.PI / 180;
    return Math.abs((b[2] - b[0]) * 111.32 * Math.cos(lat) * (b[3] - b[1]) * 110.574); }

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
  function ready(){
    var ok = bbox && km2(bbox) >= MIN_KM2 && km2(bbox) <= MAX_KM2 && /^\d{4}-\d\d-\d\d$/.test($("fl-date").value);
    $("fl-run").disabled = !ok;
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
      var c = corner; stopDraw(); unpick();
      setBox([c.lng, c.lat, e.latlng.lng, e.latlng.lat]);
    });
    map.on("mousemove", function(e){
      if (!drawing || !corner) return;
      var bd = [[corner.lat, corner.lng], [e.latlng.lat, e.latlng.lng]];
      if (ghost) ghost.setBounds(bd); else ghost = L.rectangle(bd, {color: "#1f5f99", weight: 2, dashArray: "4 6", fillOpacity: .08}).addTo(map);
    });
    if (bbox) setBox(bbox, true);
    if (run) showLayer();
  }
  // 結果が出たら、地図を結果の欄に移す（結果と地図を並べて見られるように。2026-12-18 佐藤さん「解析結果を画像で確認できないの？」）
  function placeMap(inResult){
    var w = $("fl-map-wrap"), to = inResult ? $("fl-rmap") : $("fl-s1");
    if (w.parentNode !== to) { if (inResult) to.appendChild(w); else to.insertBefore(w, $("fl-aoi")); }
    $("fl-maphere").hidden = !inResult;
    if (map) map.invalidateSize();
  }
  function stopDraw(){ drawing = false; corner = null; if (ghost) { map.removeLayer(ghost); ghost = null; }
    $("fl-draw").classList.remove("on"); $("fl-draw").setAttribute("aria-pressed", "false"); $("fl-tip").textContent = "";
    map.getContainer().style.cursor = ""; }
  $("fl-open").addEventListener("click", openMap);
  $("fl-draw").addEventListener("click", function(){
    if (drawing) { stopDraw(); return; }
    drawing = true; corner = null; this.classList.add("on"); this.setAttribute("aria-pressed", "true");
    $("fl-tip").textContent = "地図の上で、四角の1つめの角を押してください。"; map.getContainer().style.cursor = "crosshair";
  });
  $("fl-example").addEventListener("click", function(){
    var ev = EVENTS.filter(function(e){ return e.date === EX.date && String(e.bbox) === String(EX.bbox); })[0];
    if (ev) { pick(ev); return; }
    if (!EX) return;
    $("fl-date").value = EX.date; openMap(); setBox(EX.bbox, true);
  });
  $("fl-date").addEventListener("input", function(){ unpick(); ready(); });

  // ---- 過去の水害を探して選ぶ（data/flood-events.json） ----
  var region = "";
  var evMax = 60;
  function md(d){ return +d.slice(5, 7) + "/" + +d.slice(8, 10); }
  function ymdJ(d){ return +d.slice(0, 4) + "年" + +d.slice(5, 7) + "月" + +d.slice(8) + "日"; }
  function evList(){
    var q = $("fl-q").value.trim().toLowerCase().replace(/[\s　]+/g, " ").split(" ").filter(Boolean);
    var okOnly = $("fl-okonly").checked;
    var hit = EVENTS.filter(function(e){
      if (region && e.region !== region) return false;
      if (okOnly && !e.ok) return false;
      var t = (e.name + " " + e.place + " " + e.region + " " + e.date.slice(0, 4) + "年 " + ymdJ(e.date) + " " + e.date).toLowerCase()
        .replace(/第/g, "").replace(/[０-９]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); });
      return q.every(function(w){ return t.indexOf(w.replace(/第/g, "").replace(/[０-９]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })) >= 0; });
    });
    $("fl-evcount").textContent = "　" + hit.length + "件";
    var shown = hit.slice(0, evMax);
    $("fl-evlist").innerHTML = hit.length ? shown.map(function(e){
      var tags = (e.ok ? '<i class="t-ok">解析できる</i>' : '<i class="t-no">前後の画像なし</i>') + (e.checked ? '<i class="t-chk">確かめた例</i>' : '<i class="t-un">未確認</i>');
      var shot = e.pre && e.post ? "<span>撮影　前 " + md(e.pre) + "・後 " + md(e.post) + "（災害の日から" + Math.round((new Date(e.post) - new Date(e.date)) / 864e5) + "日後）</span>" : "";
      return '<li><button type="button" data-id="' + esc(e.id) + '"' + (e.ok ? "" : " disabled") + (pref && pref.id === e.id ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '><em>' + tags + "</em><b>" + esc(e.place) + "</b><span>" + esc(e.name) + "　" + ymdJ(e.date) + (e.region === "海外" ? "　海外" : "") + "</span>" + shot + "</button></li>"; }).join("")
        + (hit.length > shown.length ? '<li class="more"><button type="button" id="fl-evmore">ほかの' + (hit.length - shown.length) + "件を見る</button></li>" : "")
      : "<li class=\"none\">見つかりませんでした。言葉を変えるか、地図で範囲を囲んで日付を入れてください。</li>";
    if ($("fl-evmore")) $("fl-evmore").onclick = function(){ evMax += 60; evList(); };
    [].forEach.call($("fl-evlist").querySelectorAll("button[data-id]"), function(bt){ bt.onclick = function(){
      pick(EVENTS.filter(function(e){ return e.id === bt.getAttribute("data-id"); })[0]); }; });
  }
  function pick(e){
    if (!e) return;
    pref = e; $("fl-date").value = e.date; openMap(); setBox(e.bbox, true);
    $("fl-picked").innerHTML = esc(e.place + "を選びました（" + e.name.replace(/（.*）/, "") + "）。" + e.see)
      + (e.link ? '　<a href="' + esc(e.link) + '" target="_blank" rel="noopener">' + esc(e.src) + "の地図</a>" : (e.src ? "　" + esc(e.src) : ""));
    evList(); $("fl-run").scrollIntoView({behavior: "smooth", block: "center"});
  }
  function unpick(){ if (!pref) return; pref = null; $("fl-picked").textContent = ""; evList(); }
  $("fl-q").addEventListener("input", function(){ evMax = 60; evList(); });
  $("fl-okonly").addEventListener("change", function(){ evMax = 60; evList(); });
  [].forEach.call(document.querySelectorAll(".fl-evtabs button"), function(bt){ bt.addEventListener("click", function(){
    region = bt.getAttribute("data-r");
    [].forEach.call(document.querySelectorAll(".fl-evtabs button"), function(x){ x.classList.toggle("on", x === bt); });
    evList(); }); });
  evList();
  $("fl-date").max = new Date().toISOString().slice(0, 10);

  // ---- 進み具合 ----
  function log(t){ var li = document.createElement("li"); li.textContent = t; $("fl-log").appendChild(li); return li; }
  function fail(t){ var e = $("fl-err"); e.textContent = t; e.hidden = false; }

  // ---- 画像を探す（STAC） ----
  function day(s, n){ var d = new Date(s + "T00:00:00+09:00"); d.setUTCDate(d.getUTCDate() + n); return d; }
  function search(b, from, to){
    var body = {collections: ["sentinel-1-rtc"], bbox: b, datetime: from.toISOString().replace(".000", "") + "/" + to.toISOString().replace(".000", ""), limit: 200};
    return fetch(STAC, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)})
      .then(function(r){ if (!r.ok) throw new Error("画像の検索に失敗しました（" + r.status + "）"); return r.json(); })
      .then(function(j){ return j.features || []; });
  }
  // 同じ日（UTC）・同じ軌道の画像を1組にする。帯の区切りが範囲にかかると、1日に2つに分かれるため
  function groups(fs){
    var g = {};
    fs.forEach(function(f){ var p = f.properties, k = p.datetime.slice(0, 10) + "|" + p["sat:relative_orbit"] + "|" + p["sat:orbit_state"];
      (g[k] = g[k] || {date: p.datetime, orbit: p["sat:relative_orbit"], state: p["sat:orbit_state"], items: []}).items.push(f); });
    return Object.keys(g).map(function(k){ return g[k]; }).sort(function(x, y){ return x.date < y.date ? -1 : 1; });
  }
  function jst(iso){ var d = new Date(new Date(iso).getTime() + 9 * 3600e3);
    return d.getUTCFullYear() + "年" + (d.getUTCMonth() + 1) + "月" + d.getUTCDate() + "日 " + d.getUTCHours() + "時" + String(d.getUTCMinutes()).padStart(2, "0") + "分"; }
  function sat(g){ return g.items.map(function(f){ return f.id.slice(0, 3).replace("S1", "Sentinel-1"); }).filter(function(v, i, a){ return a.indexOf(v) === i; }).join("・"); }
  function dir(g){ return g.state === "ascending" ? "北へ進む軌道" : "南へ進む軌道"; }

  // ---- 切り出しを受け取る（.npy） ----
  function npy(buf){
    var u8 = new Uint8Array(buf);
    if (u8[0] !== 0x93 || String.fromCharCode.apply(null, u8.subarray(1, 6)) !== "NUMPY") throw new Error("画像の形式が読めませんでした");
    var v = u8[6], hl = v === 1 ? u8[8] | (u8[9] << 8) : new DataView(buf).getUint32(8, true), off = (v === 1 ? 10 : 12) + hl;
    var hd = new TextDecoder().decode(u8.subarray(v === 1 ? 10 : 12, off));
    if (hd.indexOf("<f4") < 0) throw new Error("画像の形式が読めませんでした");
    var sh = hd.match(/shape': \(([^)]*)\)/)[1].split(",").map(function(s){ return parseInt(s, 10); }).filter(function(n){ return !isNaN(n); });
    return {shape: sh, data: new Float32Array(buf.slice(off))};
  }
  function fetchItem(f, b, W, H){
    var u = DATA + b.map(function(x){ return x.toFixed(6); }).join(",") + "/" + W + "x" + H + ".npy?collection=sentinel-1-rtc&item=" + encodeURIComponent(f.id) + "&assets=vv&return_mask=false";
    return fetch(u).then(function(r){ if (!r.ok) throw new Error("画像を受け取れませんでした（" + r.status + "）"); return r.arrayBuffer(); }).then(npy);
  }
  // 1組の画像を貼り合わせて dB にする。データのない所は NaN
  function readGroup(g, b, W, H){
    return Promise.all(g.items.map(function(f){ return fetchItem(f, b, W, H); })).then(function(rs){
      var n = W * H, out = new Float32Array(n).fill(NaN);
      rs.forEach(function(r){ var d = r.data; for (var i = 0; i < n; i++) { var v = d[i]; if (v > 0 && isNaN(out[i])) out[i] = 10 * Math.log10(v); } });
      return out;
    });
  }
  // 5×5 のメディアン（スペックルをならす）。データのない画素は数えない
  function median5(src, W, H){
    var out = new Float32Array(W * H), buf = new Float32Array(25);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var i = y * W + x; if (isNaN(src[i])) { out[i] = NaN; continue; }
      var k = 0;
      for (var dy = -2; dy <= 2; dy++) { var yy = y + dy; if (yy < 0 || yy >= H) continue;
        for (var dx = -2; dx <= 2; dx++) { var xx = x + dx; if (xx < 0 || xx >= W) continue; var v = src[yy * W + xx]; if (!isNaN(v)) buf[k++] = v; } }
      var s = buf.subarray(0, k).sort(); out[i] = k % 2 ? s[(k - 1) / 2] : (s[k / 2 - 1] + s[k / 2]) / 2;
    }
    return out;
  }
  function tick(){ return new Promise(function(r){ setTimeout(r, 30); }); }

  // ---- 解析 ----
  $("fl-run").addEventListener("click", function(){
    var b = bbox.slice(), ev = $("fl-date").value, btn = this;
    btn.disabled = true; $("fl-log").innerHTML = ""; $("fl-err").hidden = true; $("fl-result").hidden = true; placeMap(false);
    log("画像を探しています…");
    Promise.all([search(b, day(ev, 0), day(ev, POST_DAYS + 1)), search(b, day(ev, -PRE_DAYS), day(ev, 0))]).then(function(res){
      var posts = groups(res[0]), pres = groups(res[1]);
      if (!posts.length) throw new Error("災害の日から" + POST_DAYS + "日のうちに、この範囲を撮った画像が見つかりませんでした。2015年より前の日付や、撮影が少ない海の上では見つからないことがあります。");
      var pairs = [];
      posts.forEach(function(p){ var m = pres.filter(function(q){ return q.orbit === p.orbit && q.state === p.state; }); if (m.length) pairs.push({post: p, pre: m[m.length - 1]}); });
      if (!pairs.length) throw new Error("後の画像はありましたが、同じ軌道で災害の日より前の画像が見つかりませんでした。日付を変えてみてください。");
      log("比べられる組が" + pairs.length + "つ見つかりました。");
      var k0 = 0;
      if (pref && pref.date === ev) pairs.some(function(p, i){ if (p.post.orbit === pref.orbit) { k0 = i; return true; } return false; });
      return analyze(b, ev, pairs, k0);
    }).catch(function(e){ fail(e.message || "解析できませんでした。通信の状態を確かめて、もう一度お試しください。"); })
      .then(function(){ btn.disabled = false; ready(); });
  });

  function analyze(b, ev, pairs, k){
    var pr = pairs[k], lat = (b[1] + b[3]) / 2, wm = (b[2] - b[0]) * 111320 * Math.cos(lat * Math.PI / 180), hm = (b[3] - b[1]) * 110574;
    var sc = Math.max(1, Math.max(wm, hm) / 10 / MAX_PX), W = Math.round(wm / 10 / sc), H = Math.round(hm / 10 / sc);
    var li = log("前（" + jst(pr.pre.date) + "）と後（" + jst(pr.post.date) + "）の画像を受け取っています…");
    return Promise.all([readGroup(pr.pre, b, W, H), readGroup(pr.post, b, W, H)]).then(function(r){
      li.textContent += " 受け取りました。";
      var li2 = log("ざらつきをならして、浸水域を計算しています…");
      return tick().then(function(){
        var bs = median5(r[0], W, H), as = median5(r[1], W, H);
        li2.textContent += " 終わりました。";
        var pxArea = (b[2] - b[0]) / W * 111320 * Math.cos(lat * Math.PI / 180) * (b[3] - b[1]) / H * 110574;
        run = {ev: ev, b: b, W: W, H: H, pre: pr.pre, post: pr.post, bs: bs, as: as, pxArea: pxArea, res: (Math.sqrt(pxArea)), pairs: pairs, k: k, th: run && run.th || TH0};
        $("fl-th").value = run.th; show();
      });
    });
  }

  // ---- 結果 ----
  function count(th){
    var R = run, n = R.W * R.H, f = 0, w = 0, v = 0;
    for (var i = 0; i < n; i++) { var a = R.as[i], b = R.bs[i]; if (isNaN(a) || isNaN(b)) continue; v++;
      if (a < th) { if (b < th) w++; else f++; } }
    return {flood: f * R.pxArea / 1e4, water: w * R.pxArea / 1e4, valid: v / n, pct: v ? f / v * 100 : 0};
  }
  function canvasOf(kind){
    var R = run, c = document.createElement("canvas"); c.width = R.W; c.height = R.H;
    var ctx = c.getContext("2d"), im = ctx.createImageData(R.W, R.H), d = im.data, th = R.th;
    for (var i = 0, n = R.W * R.H; i < n; i++) {
      var a = R.as[i], b = R.bs[i], o = i * 4;
      if (kind === "flood") {
        if (isNaN(a) || isNaN(b) || a >= th) continue;
        if (b < th) { d[o] = 18; d[o + 1] = 49; d[o + 2] = 79; d[o + 3] = 150; }   // 前から水（紺）
        else { d[o] = 64; d[o + 1] = 190; d[o + 2] = 255; d[o + 3] = 140; }      // 新しく水（薄い透明な水色。2026-12-18 佐藤さんの依頼）
      } else {
        var v = kind === "after" ? a : b; if (isNaN(v)) continue;
        var g = Math.max(0, Math.min(255, (v + 25) / 25 * 255)); d[o] = d[o + 1] = d[o + 2] = g; d[o + 3] = 255;
      }
    }
    ctx.putImageData(im, 0, 0); return c;
  }
  function layerKind(){ return (document.querySelector('input[name="fl-layer"]:checked') || {}).value || "flood"; }
  function showLayer(){
    if (!map || !run) return;
    if (over) { map.removeLayer(over); over = null; }
    var k = layerKind(); if (k === "none") return;
    over = L.imageOverlay(canvasOf(k).toDataURL(), [[run.b[1], run.b[0]], [run.b[3], run.b[2]]], {opacity: k === "flood" ? 1 : .9}).addTo(map);
  }
  [].forEach.call(document.querySelectorAll('input[name="fl-layer"]'), function(r){ r.addEventListener("change", showLayer); });

  function hist(){
    var c = $("fl-hist"), ctx = c.getContext("2d"), W = c.width, H = c.height, lo = -30, hi = 5, nb = 70, pad = 28;
    var hb = new Array(nb).fill(0), ha = new Array(nb).fill(0), R = run;
    for (var i = 0, n = R.W * R.H; i < n; i++) {
      var a = R.as[i], b = R.bs[i];
      if (!isNaN(a)) { var j = Math.floor((a - lo) / (hi - lo) * nb); if (j >= 0 && j < nb) ha[j]++; }
      if (!isNaN(b)) { var q = Math.floor((b - lo) / (hi - lo) * nb); if (q >= 0 && q < nb) hb[q]++; }
    }
    var mx = Math.max.apply(null, ha.concat(hb)) || 1, bw = (W - pad * 2) / nb;
    ctx.clearRect(0, 0, W, H); ctx.font = "12px sans-serif"; ctx.fillStyle = "#5b6b7c";
    function bars(h, col){ ctx.fillStyle = col; h.forEach(function(v, i){ var y = (H - pad) * v / mx; ctx.fillRect(pad + i * bw, H - pad - y, bw - 1, y); }); }
    bars(hb, "rgba(31,95,153,.55)"); bars(ha, "rgba(224,162,27,.6)");
    ctx.fillStyle = "#5b6b7c";
    for (var t = -30; t <= 5; t += 5) { var x = pad + (t - lo) / (hi - lo) * (W - pad * 2); ctx.fillText(String(t), x - 8, H - 8); }
    var tx = pad + (R.th - lo) / (hi - lo) * (W - pad * 2);
    ctx.strokeStyle = "#e63946"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tx, 6); ctx.lineTo(tx, H - pad); ctx.stroke();
    ctx.fillStyle = "#e63946"; ctx.fillText("しきい値", tx + 4, 16);
    ctx.fillStyle = "#5b6b7c"; ctx.textAlign = "right"; ctx.fillText("dB（右ほど明るい）", W - pad, 16); ctx.textAlign = "left";
  }
  function show(){
    var R = run, c = count(R.th), lag = Math.round((new Date(R.post.date) - day(R.ev, 0)) / 86400e3 * 10) / 10;
    $("fl-result").hidden = false; $("fl-th-v").textContent = dbTxt(R.th);
    $("fl-year").textContent = [R.pre.date.slice(0, 4), R.post.date.slice(0, 4)].filter(function(v, i, a){ return a.indexOf(v) === i; }).join(", ");
    // 比べる組を選ぶ
    $("fl-pick").innerHTML = R.pairs.length > 1 ? '<label for="fl-pair" class="fl-lab">比べる組</label> <select id="fl-pair">' + R.pairs.map(function(p, i){
      return '<option value="' + i + '"' + (i === R.k ? " selected" : "") + ">後 " + esc(jst(p.post.date)) + "　前 " + esc(jst(p.pre.date)) + "（軌道" + p.post.orbit + "番）</option>"; }).join("") + "</select>" : "";
    var sel = $("fl-pair"); if (sel) sel.onchange = function(){ var k = +this.value; $("fl-log").innerHTML = ""; $("fl-err").hidden = true;
      analyze(R.b, R.ev, R.pairs, k).catch(function(e){ fail(e.message); }); };
    // 決まった文の説明
    var s = [];
    s.push("<p><b>新しく水に覆われたと推定した範囲は、約" + fmt(c.flood) + " ha（約" + fmt(c.flood / 100, 2) + " km²）</b>で、囲んだ範囲の約" + fmt(c.pct, 1) + "%です。前から水だった所（川・池など）の約" + fmt(c.water) + " ha は数えていません。</p>");
    s.push("<p>前の画像は " + esc(jst(R.pre.date)) + "、後の画像は " + esc(jst(R.post.date)) + " に撮られたもので（日本時間。前は " + esc(sat(R.pre)) + "、後は " + esc(sat(R.post)) + "）、どちらも軌道" + R.post.orbit + "番（" + dir(R.post) + "）です。後の画像は災害の日の0時から約" + fmt(lag, 1) + "日後のもので、それまでに引いた水は写っていません。画素の大きさは約" + fmt(R.res) + " m 四方です。</p>");
    if (c.valid < .95) s.push("<p class=\"warn\">囲んだ範囲の約" + fmt((1 - c.valid) * 100) + "%は、前か後の画像にデータがなく、数えていません。</p>");
    var t15 = count(-15).flood, t18 = count(-18).flood;
    s.push("<p>しきい値は " + dbTxt(R.th) + " です。−15 dB にすると約" + fmt(t15) + " ha、−18 dB にすると約" + fmt(t18) + " ha になり、決め方しだいで面積は大きく変わります。</p>");
    if (pref && pref.date === R.ev && String(pref.bbox) === String(R.b)) s.unshift('<p class="fl-evnote"><b>' + esc(pref.place) + "（" + esc(pref.name) + "）</b>　" + esc(pref.see) + "</p>");
    $("fl-report").innerHTML = s.join("");
    var rows = [-14, -15, -16, -17, -18, -19, -20].map(function(t){ return "<tr" + (t === R.th ? ' class="on"' : "") + "><th>" + dbTxt(t) + "</th><td>約" + fmt(count(t).flood) + " ha</td></tr>"; });
    $("fl-sens").innerHTML = "<caption>しきい値と、新しく水に覆われた面積</caption>" + rows.join("");
    var q = "浸水域を調べるツールで、" + R.ev + " の災害の前後を Sentinel-1 で比べました。北緯" + R.b[1].toFixed(3) + "〜" + R.b[3].toFixed(3) + "、東経" + R.b[0].toFixed(3) + "〜" + R.b[2].toFixed(3) + " の範囲で、しきい値 " + dbTxt(R.th) + " のとき、新しく水に覆われたと推定した範囲は約" + fmt(c.flood) + " ha でした（−15 dB で約" + fmt(t15) + " ha、−18 dB で約" + fmt(t18) + " ha）。前の画像は " + jst(R.pre.date) + "、後の画像は " + jst(R.post.date) + " です。この結果をどう読み、何に気をつけて確かめればよいか教えてください。";
    $("fl-ai").href = ROOT + "ai/?q=" + encodeURIComponent(q);
    hist(); if (!map) openMap(); placeMap(true);
    if (map) { showLayer(); map.fitBounds([[R.b[1], R.b[0]], [R.b[3], R.b[2]]], {padding: [20, 20]}); }
    $("fl-result").scrollIntoView({behavior: "smooth", block: "start"});
  }
  var thTimer = null;
  $("fl-th").addEventListener("input", function(){
    if (!run) return; run.th = +this.value; $("fl-th-v").textContent = dbTxt(run.th);
    clearTimeout(thTimer); thTimer = setTimeout(function(){ var y = window.scrollY; show(); window.scrollTo(0, y); }, 150);
  });

  // 結果の画像を保存（後の画像＋浸水の推定＋凡例・出典）
  $("fl-png").addEventListener("click", function(){
    if (!run) return;
    var R = run, foot = 64, c = document.createElement("canvas"); c.width = Math.max(R.W, 1000); c.height = R.H + foot;
    var ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(canvasOf("after"), 0, 0); ctx.globalAlpha = .85; ctx.drawImage(canvasOf("flood"), 0, 0); ctx.globalAlpha = 1;
    var cc = count(R.th); ctx.fillStyle = "#12314f"; ctx.font = "bold 15px sans-serif";
    ctx.fillText("浸水の推定（水色）　約" + fmt(cc.flood) + " ha　しきい値 " + dbTxt(R.th) + "　前 " + jst(R.pre.date) + "　後 " + jst(R.post.date), 8, R.H + 24);
    ctx.font = "12px sans-serif"; ctx.fillStyle = "#5b6b7c";
    ctx.fillText("学習用の推定で、精度は確かめていません。Contains modified Copernicus Sentinel data " + $("fl-year").textContent + ". RTC via Microsoft Planetary Computer.", 8, R.H + 48);
    var a = document.createElement("a"); a.download = "flood-" + R.ev + ".png"; a.href = c.toDataURL("image/png"); a.click();
  });
})();
