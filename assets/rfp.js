// 衛星データの要件の相談（RFI・RFP）。business/rfp/（scripts/rfp.py が形を作る。2026-12-16）
// - 6つのステップ＋確認。必須（data-need）が埋まるまで次へ進めない
// - 対象の範囲は地図（Leaflet・地理院タイル。「地図を開いて描く」を押したときだけ読む）か、KML・KMZ・GeoJSON・SHP（ZIP）の取り込み
// - 入れかけの内容は S2D.store の s2d-rfp-draft-v1（sdb- で始めないので、記録の同期には乗らない）
// - 送り先は Supabase の rfp_requests（supabase/rfp.sql）と、まとめの文を support_tickets（kind=business）
(function(){
  var SB = "https://zwzmcagvyjtxgtvegcxn.supabase.co", KEY = "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8";
  var DRAFT = "s2d-rfp-draft-v1";
  var $ = function(i){ return document.getElementById(i); };
  var form = $("rf"); if (!form) return;
  var steps = [].slice.call(form.querySelectorAll(".rf-step")), nav = [].slice.call(document.querySelectorAll("#rf-nav li"));
  var cur = 0, LAST = steps.length - 1;
  var store = (window.S2D && S2D.store) || {get: function(k, d){ return d; }, set: function(){}, remove: function(){}};
  var esc = function(s){ return String(s == null ? "" : s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); };

  // ---------------------------------------------------------------- 範囲（AOI）
  // geo = {polys: [[[lon,lat],...]], lines: [[[lon,lat],...]], pts: [[lon,lat]]}
  var geo = {polys: [], lines: [], pts: []}, geoSrc = "";
  var R = 6371.0088, rad = Math.PI / 180;
  function lineKm(c){ var s = 0; for (var i = 1; i < c.length; i++) { var a = c[i - 1], b = c[i], dl = (b[0] - a[0]) * rad, p1 = a[1] * rad, p2 = b[1] * rad;
    var h = Math.pow(Math.sin((p2 - p1) / 2), 2) + Math.cos(p1) * Math.cos(p2) * Math.pow(Math.sin(dl / 2), 2); s += 2 * R * Math.asin(Math.min(1, Math.sqrt(h))); } return s; }
  function polyKm2(c){ var s = 0, n = c.length; if (n < 3) return 0; for (var i = 0; i < n; i++) { var a = c[i], b = c[(i + 1) % n];
    s += (b[0] - a[0]) * rad * (2 + Math.sin(a[1] * rad) + Math.sin(b[1] * rad)); } return Math.abs(s * R * R / 2); }
  function stats(){
    var area = 0, len = 0; geo.polys.forEach(function(p){ area += polyKm2(p); }); geo.lines.forEach(function(l){ len += lineKm(l); });
    return {area: area, len: len, pts: geo.pts.length, empty: !geo.polys.length && !geo.lines.length && !geo.pts.length};
  }
  function fmt(v){ return v >= 100 ? Math.round(v).toLocaleString("ja-JP") : v >= 1 ? v.toFixed(1) : v.toFixed(2); }
  function autoShape(){
    var s = stats(); if (s.empty) return;
    var v = s.area > 0 ? "面" : s.len > 0 ? "線状" : "複数地点";
    var el = form.querySelector('input[name="f-shape"][value="' + v + '"]'); if (el) el.checked = true;
  }
  function showSum(){
    var s = stats(), box = $("aoi-sum");
    $("aoi-clear").hidden = s.empty;
    if (s.empty) { box.hidden = true; box.innerHTML = ""; taskCost(); return; }
    var parts = [];
    if (s.area > 0) parts.push("面積　約" + fmt(s.area) + " km²（" + geo.polys.length + "か所）");
    if (s.len > 0) parts.push("延長　約" + fmt(s.len) + " km（" + geo.lines.length + "本）");
    if (s.pts) parts.push("地点　" + s.pts + "か所");
    box.innerHTML = "<b>取り込んだ範囲</b>" + (geoSrc ? "（" + esc(geoSrc) + "）" : "") + "<br>" + parts.join("<br>");
    box.hidden = false; taskCost();
  }
  function setGeo(g, src){
    geo = g; geoSrc = src || ""; autoShape(); showSum(); drawGeo(true); save();
    var f = form.querySelector('.rf-f[data-id="aoi"]'); if (f) f.classList.remove("bad");
  }
  function aoiErr(t){ var e = $("aoi-err"); e.textContent = t || ""; e.style.display = t ? "block" : "none"; }

  // GeoJSON
  function fromGeoJSON(o){
    var g = {polys: [], lines: [], pts: []};
    function geom(x){ if (!x) return; var c = x.coordinates, t = x.type;
      if (t === "Polygon") g.polys.push(c[0].map(xy));
      else if (t === "MultiPolygon") c.forEach(function(p){ g.polys.push(p[0].map(xy)); });
      else if (t === "LineString") g.lines.push(c.map(xy));
      else if (t === "MultiLineString") c.forEach(function(l){ g.lines.push(l.map(xy)); });
      else if (t === "Point") g.pts.push(xy(c));
      else if (t === "MultiPoint") c.forEach(function(p){ g.pts.push(xy(p)); });
      else if (t === "GeometryCollection") (x.geometries || []).forEach(geom); }
    function xy(p){ return [+p[0], +p[1]]; }
    if (o.type === "FeatureCollection") (o.features || []).forEach(function(f){ geom(f.geometry); });
    else if (o.type === "Feature") geom(o.geometry); else geom(o);
    return g;
  }
  // KML
  function fromKML(text){
    var doc = new DOMParser().parseFromString(text, "application/xml"), g = {polys: [], lines: [], pts: []};
    if (doc.getElementsByTagName("parsererror").length) throw new Error("KML を読めませんでした");
    function coords(el){ var c = el.getElementsByTagNameNS("*", "coordinates")[0]; if (!c) return [];
      return c.textContent.trim().split(/\s+/).map(function(t){ var a = t.split(","); return [+a[0], +a[1]]; }).filter(function(p){ return isFinite(p[0]) && isFinite(p[1]); }); }
    [].forEach.call(doc.getElementsByTagNameNS("*", "Polygon"), function(p){ var o = p.getElementsByTagNameNS("*", "outerBoundaryIs")[0] || p; var c = coords(o); if (c.length > 2) g.polys.push(c); });
    [].forEach.call(doc.getElementsByTagNameNS("*", "LineString"), function(l){ var c = coords(l); if (c.length > 1) g.lines.push(c); });
    [].forEach.call(doc.getElementsByTagNameNS("*", "Point"), function(p){ var c = coords(p); if (c.length) g.pts.push(c[0]); });
    return g;
  }
  // ZIP（KMZ と SHP の ZIP）。中身の一覧と、名前で取り出す関数を返す
  function unzip(buf){
    var v = new DataView(buf), u8 = new Uint8Array(buf), e = -1;
    for (var i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error("ZIP を読めませんでした");
    var n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true), files = {};
    for (var k = 0; k < n; k++) {
      var method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nlen = v.getUint16(p + 28, true), xlen = v.getUint16(p + 30, true), clen = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
      var name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
      files[name] = {method: method, csize: csize, off: off}; p += 46 + nlen + xlen + clen;
    }
    function get(name){
      var f = files[name], lo = f.off, start = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), data = u8.slice(start, start + f.csize);
      if (f.method === 0) return Promise.resolve(data.buffer);
      if (f.method !== 8 || typeof DecompressionStream === "undefined") return Promise.reject(new Error("この ZIP の形は読めません"));
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer();
    }
    return {names: Object.keys(files), get: get};
  }
  // SHP（緯度経度のものだけ）
  function fromSHP(buf, prj){
    if (prj && /PROJCS/i.test(prj)) throw new Error("平面直角座標などの投影された座標の SHP です。緯度経度（WGS84・JGD2011）で書き出すか、KML に変えて取り込んでください");
    var v = new DataView(buf), g = {polys: [], lines: [], pts: []}, p = 100;
    while (p + 12 <= buf.byteLength) {
      var len = v.getInt32(p + 4, false) * 2, c = p + 8, t = v.getInt32(c, true);
      var base = t % 10;   // 1 点・3 線・5 面・8 多点（Z・M も同じ並び）
      if (base === 1) g.pts.push([v.getFloat64(c + 4, true), v.getFloat64(c + 12, true)]);
      else if (base === 3 || base === 5) {
        var np = v.getInt32(c + 36, true), npt = v.getInt32(c + 40, true), parts = [], q = c + 44 + np * 4;
        for (var i = 0; i < np; i++) parts.push(v.getInt32(c + 44 + i * 4, true)); parts.push(npt);
        for (var j = 0; j < np; j++) { var ring = []; for (var k = parts[j]; k < parts[j + 1]; k++) ring.push([v.getFloat64(q + k * 16, true), v.getFloat64(q + k * 16 + 8, true)]);
          if (base === 5) { if (j === 0 || polyKm2(ring) > 0 && isOuter(ring)) g.polys.push(ring); } else g.lines.push(ring); }
      } else if (base === 8) { var m = v.getInt32(c + 36, true); for (var x = 0; x < m; x++) g.pts.push([v.getFloat64(c + 40 + x * 16, true), v.getFloat64(c + 48 + x * 16, true)]); }
      p += 8 + len;
    }
    var bad = [].concat.apply([], g.polys.concat(g.lines)).concat(g.pts).some(function(q){ return Math.abs(q[0]) > 180 || Math.abs(q[1]) > 90; });
    if (bad) throw new Error("座標が緯度経度ではないようです。緯度経度（WGS84・JGD2011）で書き出してください");
    return g;
  }
  function isOuter(ring){ var s = 0; for (var i = 0; i < ring.length - 1; i++) s += (ring[i + 1][0] - ring[i][0]) * (ring[i + 1][1] + ring[i][1]); return s > 0; } // SHP の外周は時計回り
  function thin(g){   // 送る大きさを抑える（1つの図形あたり2,000点まで）
    function t(c){ if (c.length <= 2000) return c.map(r6); var step = Math.ceil(c.length / 2000), o = []; for (var i = 0; i < c.length; i += step) o.push(r6(c[i])); o.push(r6(c[c.length - 1])); return o; }
    function r6(p){ return [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6]; }
    return {polys: g.polys.slice(0, 50).map(t), lines: g.lines.slice(0, 50).map(t), pts: g.pts.slice(0, 500).map(r6)};
  }
  $("aoi-file").addEventListener("change", function(){
    var f = this.files[0]; this.value = ""; if (!f) return; aoiErr("");
    if (f.size > 30 * 1024 * 1024) { aoiErr("ファイルが大きすぎます（30MBまで）"); return; }
    var name = f.name.toLowerCase();
    f.arrayBuffer().then(function(buf){
      if (/\.kml$/.test(name)) return fromKML(new TextDecoder().decode(buf));
      if (/\.(geojson|json)$/.test(name)) return fromGeoJSON(JSON.parse(new TextDecoder().decode(buf)));
      if (/\.shp$/.test(name)) return fromSHP(buf, "");
      if (/\.(kmz|zip)$/.test(name)) {
        var z = unzip(buf), kml = z.names.filter(function(n){ return /\.kml$/i.test(n); })[0], shp = z.names.filter(function(n){ return /\.shp$/i.test(n); })[0];
        if (kml) return z.get(kml).then(function(b){ return fromKML(new TextDecoder().decode(b)); });
        if (shp) { var prj = z.names.filter(function(n){ return /\.prj$/i.test(n); })[0];
          return Promise.all([z.get(shp), prj ? z.get(prj) : Promise.resolve(null)]).then(function(a){ return fromSHP(a[0], a[1] ? new TextDecoder().decode(a[1]) : ""); }); }
        throw new Error("ZIP の中に KML か SHP が見つかりませんでした");
      }
      throw new Error("KML・KMZ・GeoJSON・SHP（ZIP）のファイルを選んでください");
    }).then(function(g){
      if (!g.polys.length && !g.lines.length && !g.pts.length) throw new Error("ファイルの中に、面・線・地点が見つかりませんでした");
      setGeo(thin(g), f.name); if (map) fitAll();
    }).catch(function(e){ aoiErr(e.message || "ファイルを読めませんでした"); });
  });
  $("aoi-clear").addEventListener("click", function(){ setGeo({polys: [], lines: [], pts: []}, ""); stopDraw(); });

  // 地図（Leaflet・地理院タイル）
  var map = null, layer = null, mode = "", work = [], workLayer = null;
  function openMap(){
    if (map || !window.L) { if (!window.L) aoiErr("地図を読み込めませんでした。ファイルの取り込みか、文字で範囲を書いてください"); return; }
    $("aoi-wrap").hidden = false;
    map = L.map("aoi-map", {doubleClickZoom: false}).setView([36.2, 138.3], 5);
    L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png", {maxZoom: 18, attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>'}).addTo(map);
    layer = L.layerGroup().addTo(map); workLayer = L.layerGroup().addTo(map);
    map.on("click", function(e){ if (!mode) return; var p = [e.latlng.lng, e.latlng.lat];
      if (mode === "pt") { geo.pts.push(p); geoSrc = mapSrc(); autoShape(); showSum(); drawGeo(); save(); return; }
      work.push(p); drawWork(); });
    drawGeo(); if (!stats().empty) fitAll();
  }
  $("aoi-open").addEventListener("click", function(){ openMap(); $("aoi-open").hidden = true; });
  function mapSrc(){ return geoSrc && geoSrc.indexOf("地図") < 0 ? geoSrc + "＋地図" : "地図"; }
  function ll(c){ return c.map(function(p){ return [p[1], p[0]]; }); }
  function drawGeo(){
    if (!layer) return; layer.clearLayers();
    var st = {color: "#1f5f99", weight: 3, fillColor: "#59a5e0", fillOpacity: .25};
    geo.polys.forEach(function(p){ L.polygon(ll(p), st).addTo(layer); });
    geo.lines.forEach(function(l){ L.polyline(ll(l), {color: "#e0a21b", weight: 4}).addTo(layer); });
    geo.pts.forEach(function(p){ L.circleMarker([p[1], p[0]], {radius: 7, color: "#12314f", fillColor: "#e0a21b", fillOpacity: 1, weight: 2}).addTo(layer); });
  }
  function fitAll(){ var b = []; geo.polys.concat(geo.lines).forEach(function(c){ b = b.concat(ll(c)); }); geo.pts.forEach(function(p){ b.push([p[1], p[0]]); });
    if (b.length) map.fitBounds(b, {padding: [20, 20], maxZoom: 15}); }
  function drawWork(){ workLayer.clearLayers(); if (!work.length) return;
    if (mode === "poly" && work.length > 2) L.polygon(ll(work), {color: "#1f5f99", dashArray: "4 6", fillOpacity: .1}).addTo(workLayer);
    else L.polyline(ll(work), {color: mode === "line" ? "#e0a21b" : "#1f5f99", dashArray: "4 6"}).addTo(workLayer);
    work.forEach(function(p){ L.circleMarker([p[1], p[0]], {radius: 4, color: "#12314f", weight: 1, fillOpacity: 1}).addTo(workLayer); });
    $("aoi-finish").hidden = !(mode === "poly" ? work.length > 2 : work.length > 1); }
  function stopDraw(){ mode = ""; work = []; if (workLayer) workLayer.clearLayers(); $("aoi-finish").hidden = true;
    [].forEach.call(document.querySelectorAll("[data-draw]"), function(b){ b.classList.remove("on"); b.setAttribute("aria-pressed", "false"); }); }
  [].forEach.call(document.querySelectorAll("[data-draw]"), function(b){ b.setAttribute("aria-pressed", "false"); b.addEventListener("click", function(){
    var m = b.getAttribute("data-draw"), was = mode === m; finish(); stopDraw(); if (was) return;
    mode = m; b.classList.add("on"); b.setAttribute("aria-pressed", "true");
    $("aoi-tip").textContent = m === "pt" ? "地図を押すと、そこに地点を置きます。" : "地図を押して点をつないでいき、「描き終える」で閉じます。";
  }); });
  function finish(){
    if (mode === "poly" && work.length > 2) geo.polys.push(work.slice());
    else if (mode === "line" && work.length > 1) geo.lines.push(work.slice());
    else return;
    geoSrc = mapSrc(); work = []; workLayer.clearLayers(); autoShape(); showSum(); drawGeo(); save(); $("aoi-finish").hidden = true;
  }
  $("aoi-finish").addEventListener("click", function(){ finish(); });

  // 新規撮影の費用の目安（「必要」を選んだとき）
  function taskCost(){
    var box = $("task-cost"); if (!box) return;
    var on = (form.querySelector('input[name="f-tasking"]:checked') || {}).value === "必要";
    if (!on) { box.hidden = true; return; }
    var s = stats(), small = s.area > 0 && s.area < 25;
    box.innerHTML = "<b>新規撮影の費用の目安</b>"
      + "<p>新規撮影は、すでに撮られた過去の画像（アーカイブ）を買うより高くなります。分解能の高い光学の衛星では、狭い範囲を頼んでも最小の発注面積（衛星により25〜100km²ほど）の分の料金がかかり、レーダー（SAR）の衛星は1シーンごとの料金です（UP42 の案内、2026年12月時点）。急ぎの撮影や、雲で撮れなかったときの扱いでも費用は変わります。</p>"
      + (small ? "<p>描いた範囲は約" + fmt(s.area) + " km²で、光学の衛星の最小の発注面積より小さいため、最小の面積の分の料金になる見込みです。</p>" : "")
      + "<p>金額の幅は、要件を整えたあとに事業者の見積もりでお伝えします。<a href=\"https://docs.up42.com/data/tasking-min-charges\" target=\"_blank\" rel=\"noopener\">出典を見る</a></p>";
    box.hidden = false;
  }

  // ---------------------------------------------------------------- 順位（評価基準）
  var rank = [];
  function drawRank(){ [].forEach.call(form.querySelectorAll(".rf-rank [data-v]"), function(b){ var i = rank.indexOf(b.getAttribute("data-v"));
    b.querySelector(".rf-no").textContent = i >= 0 ? (i + 1) : ""; b.classList.toggle("on", i >= 0); b.setAttribute("aria-pressed", i >= 0 ? "true" : "false"); }); }
  [].forEach.call(form.querySelectorAll(".rf-rank [data-v]"), function(b){ b.addEventListener("click", function(){
    var v = b.getAttribute("data-v"), i = rank.indexOf(v); if (i >= 0) rank.splice(i, 1); else rank.push(v); drawRank(); save();
    b.closest(".rf-f").classList.remove("bad"); }); });

  // ---------------------------------------------------------------- 値を読む・確かめる
  function val(f){
    var id = f.getAttribute("data-id"), t = f.getAttribute("data-type"), o = {};
    var note = $("f-" + id + "-note"); if (note && note.value.trim()) o.note = note.value.trim();
    if (t === "radio") { var c = f.querySelector('input[name="f-' + id + '"]:checked'); o.v = c ? c.value : ""; o.t = c ? c.getAttribute("data-t") : ""; }
    else if (t === "check") o.v = [].map.call(f.querySelectorAll('input[name="f-' + id + '"]:checked'), function(x){ return x.value; });
    else if (t === "date") { o.v = $("f-" + id).value; o.tbd = $("f-" + id + "-tbd").checked; }
    else if (t === "period") o.v = {past: $("f-period-past").checked, from: $("f-period-from").value, next: $("f-period-next").checked, to: $("f-period-to").value};
    else if (t === "rank") o.v = rank.slice();
    else if (t === "aoi") { var s = stats(); o.v = {text: $("f-aoi-text").value.trim(), src: geoSrc, area_km2: Math.round(s.area * 100) / 100, length_km: Math.round(s.len * 10) / 10, points: s.pts}; }
    else o.v = ($("f-" + id).value || "").trim();
    if (id === "access") o.nofly = $("f-nofly").checked;
    if (id === "budget") { var sc = form.querySelector('input[name="f-secured"]:checked'); o.secured = sc ? sc.value : ""; }
    return o;
  }
  function filled(f){
    var t = f.getAttribute("data-type"), o = val(f), v = o.v;
    if (f.hasAttribute("data-noteneed") && !o.note) return false;
    if (t === "email") return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
    if (t === "check" || t === "rank") return v.length > 0 && (f.getAttribute("data-id") !== "see" || v.indexOf("その他") < 0 || !!o.note);
    if (t === "date") return !!v || o.tbd;
    if (t === "period") return (v.past && !!v.from) || (v.next && !!v.to);
    if (t === "aoi") return !stats().empty || v.text.length >= 2;
    return !!v;
  }
  function text(f){   // 確認の画面とまとめの文に出す形
    var t = f.getAttribute("data-type"), o = val(f), v = o.v, s = "";
    if (t === "radio") s = o.t; else if (t === "check" || t === "rank") s = v.join(t === "rank" ? "＞" : "、");
    else if (t === "date") s = o.tbd ? "未定" : v;
    else if (t === "period") s = [v.past ? "過去の分（" + (v.from || "いつからか未定") + "から）" : "", v.next ? "これからの分（" + (v.to || "いつまでか未定") + "まで）" : ""].filter(Boolean).join("＋");
    else if (t === "aoi") s = [v.area_km2 ? "面積 約" + fmt(v.area_km2) + "km²" : "", v.length_km ? "延長 約" + fmt(v.length_km) + "km" : "", v.points ? "地点 " + v.points + "か所" : "", v.src ? "（" + v.src + "）" : "", v.text].filter(Boolean).join("　");
    else s = v;
    if (f.getAttribute("data-id") === "shape" && v === "線状" && stats().len) s += "、延長 約" + fmt(stats().len) + "km";
    if (o.nofly) s += "（飛行禁止の空域を含む）";
    if (o.secured) s += "、" + o.secured;
    if (o.note) s += (s ? "　" : "") + o.note;
    return s;
  }
  function checkStep(i){
    var good = true;
    [].forEach.call(steps[i].querySelectorAll("[data-need]"), function(f){
      var ok = f.classList.contains("rf-f") ? filled(f) : $("rf-agree").checked;
      f.classList.toggle("bad", !ok);
      if (!ok && good) { good = false; var el = f.querySelector("input,textarea,select,button"); if (el && el.focus) el.focus(); f.scrollIntoView({block: "center", behavior: "smooth"}); }
    });
    return good;
  }

  // ---------------------------------------------------------------- 入れかけの内容を残す
  var saveT = 0;
  function save(){
    clearTimeout(saveT);
    saveT = setTimeout(function(){
      var d = {at: Date.now(), cur: cur, rank: rank, geo: geo, geoSrc: geoSrc, v: {}};
      [].forEach.call(form.querySelectorAll("input,textarea,select"), function(el){
        if (!el.id && !el.name || el.type === "file" || el.id === "rf-web" || el.id === "rf-agree") return;
        if (el.type === "radio" || el.type === "checkbox") { if (el.checked) d.v[el.id || (el.name + "=" + el.value)] = true; }
        else if (el.value) d.v[el.id] = el.value;
      });
      store.set(DRAFT, d); $("rf-saved").textContent = "このブラウザに保存しました";
    }, 400);
  }
  function load(){
    var d = store.get(DRAFT, null); if (!d || !d.v) return;
    if (Date.now() - (d.at || 0) > 60 * 864e5) { store.remove(DRAFT); return; }
    [].forEach.call(form.querySelectorAll("input,textarea,select"), function(el){
      if (el.type === "radio" || el.type === "checkbox") { if (d.v[el.id || (el.name + "=" + el.value)]) el.checked = true; }
      else if (el.type !== "file" && d.v[el.id] != null) el.value = d.v[el.id];
    });
    rank = d.rank || []; geo = d.geo || geo; geoSrc = d.geoSrc || ""; drawRank(); showSum();
    cur = Math.min(d.cur || 0, LAST - 1);
    $("rf-saved").textContent = "前に入れた内容を読み込みました";
  }
  form.addEventListener("input", function(e){ var f = e.target.closest(".rf-f, .f"); if (f) f.classList.remove("bad"); if (e.target.name === "f-tasking") taskCost(); save(); });
  form.addEventListener("change", function(e){ var f = e.target.closest(".rf-f, .f"); if (f) f.classList.remove("bad"); if (e.target.name === "f-tasking") taskCost(); save(); });

  // ---------------------------------------------------------------- 確認とステップの移り
  var specs = (window.RFP || {}).steps || [];
  function fieldEls(){ return [].slice.call(form.querySelectorAll(".rf-f")); }
  function summary(){
    var h = "";
    specs.forEach(function(s, i){
      h += '<div class="rf-sum"><div class="rf-sum-h"><h3>ステップ' + (i + 1) + "　" + esc(s.title) + '</h3><button type="button" class="rf-edit" data-go="' + i + '">直す</button></div><dl>';
      s.fields.forEach(function(sf){ var f = form.querySelector('.rf-f[data-id="' + sf.id + '"]'), t = text(f);
        h += "<dt>" + esc(sf.label) + "</dt><dd>" + (t ? esc(t) : '<span class="rf-none">なし</span>') + "</dd>"; });
      h += "</dl></div>";
      if (i === 0) h += '<p class="help rf-hide">ステップ1は受注側に見せません。</p>';
    });
    $("rf-sum").innerHTML = h;
    [].forEach.call($("rf-sum").querySelectorAll("[data-go]"), function(b){ b.addEventListener("click", function(){ go(+b.getAttribute("data-go")); }); });
  }
  function go(i){
    cur = Math.max(0, Math.min(LAST, i));
    steps.forEach(function(s, k){ s.hidden = k !== cur; });
    nav.forEach(function(n, k){ n.classList.toggle("on", k === cur); n.classList.toggle("done", k < cur); if (k === cur) n.setAttribute("aria-current", "step"); else n.removeAttribute("aria-current"); });
    $("rf-back").style.visibility = cur ? "visible" : "hidden";
    $("rf-next").hidden = cur === LAST; $("rf-send").hidden = cur !== LAST;
    if (cur === LAST) summary();
    if (cur === 2 && map) setTimeout(function(){ map.invalidateSize(); }, 50);
    taskCost();
    var top = $("rf-nav").getBoundingClientRect().top + window.scrollY - 70; if (window.scrollY > top) window.scrollTo({top: top});
  }
  $("rf-next").addEventListener("click", function(){ if (!checkStep(cur)) return; finish(); save(); go(cur + 1); });
  $("rf-back").addEventListener("click", function(){ go(cur - 1); });
  nav.forEach(function(n, k){ n.addEventListener("click", function(){
    if (k <= cur) { go(k); return; }
    for (var i = cur; i < k; i++) if (!checkStep(i)) { go(i); checkStep(i); return; }
    go(k); }); });

  // ---------------------------------------------------------------- 送る
  form.addEventListener("submit", function(ev){
    ev.preventDefault(); $("rf-fail").style.display = "none";
    if ($("rf-web").value) return;
    for (var i = 0; i < LAST; i++) if (!checkStep(i)) { go(i); checkStep(i); return; }
    if (!checkStep(LAST)) return;
    var b = $("rf-send"); b.disabled = true; b.textContent = "送信しています…";
    var get = function(id){ return val(form.querySelector('.rf-f[data-id="' + id + '"]')); };
    var data = {}, lines = [];
    specs.forEach(function(s, i){
      lines.push("■ステップ" + (i + 1) + "　" + s.title);
      s.fields.forEach(function(sf){ var f = form.querySelector('.rf-f[data-id="' + sf.id + '"]'), t = text(f);
        lines.push("・" + sf.label + "　" + (t || "なし"));
        if (i > 0) data[sf.id] = {label: sf.label, text: t, value: val(f)}; });
    });
    var g = thin(geo), feats = [];
    g.polys.forEach(function(c){ var r = c.slice(); if (r.length && (r[0][0] !== r[r.length - 1][0] || r[0][1] !== r[r.length - 1][1])) r.push(r[0]); feats.push({type: "Feature", properties: {}, geometry: {type: "Polygon", coordinates: [r]}}); });
    g.lines.forEach(function(c){ feats.push({type: "Feature", properties: {}, geometry: {type: "LineString", coordinates: c}}); });
    g.pts.forEach(function(c){ feats.push({type: "Feature", properties: {}, geometry: {type: "Point", coordinates: c}}); });
    var email = get("email").v, page = (document.referrer || location.href).slice(0, 300);
    var u = (window.S2D && S2D.auth && S2D.auth.user) || null;
    data.want = {label: "ご希望", text: text(form.querySelector('.rf-f[data-id="want"]')), value: get("want")};
    data.member = {label: "会員の確認", text: u ? "ログイン中の会員" : "", value: {v: u ? u.id : ""}};
    var row = {company: get("company").v || null, dept: get("dept").v || null, contact_name: get("person").v || null, contact_email: email, tel: get("tel").v || null,
      industry: null, disclose: get("disclose").v || "hide", data: data, aoi: feats.length ? {type: "FeatureCollection", features: feats} : null, page: page};
    var body = "【衛星データの要件の相談（RFI・RFP）】\n" + lines.join("\n");
    if (body.length > 3990) body = body.slice(0, 3960) + "\n（長いため途中まで。全文は rfp_requests）";
    var ticket = {email: email, name: get("person").v || null, org: ((get("company").v || "") + " " + (get("dept").v || "")).trim().slice(0, 150) || null, kind: "business", body: body, page: ("business/rfp/ " + page).slice(0, 300)};
    var post = function(table, obj){ return fetch(SB + "/rest/v1/" + table, {method: "POST", headers: {apikey: KEY, "Content-Type": "application/json", Prefer: "return=minimal"}, body: JSON.stringify(obj)}); };
    var rfpOk = false;
    post("rfp_requests", row).then(function(res){ rfpOk = res.ok; }).catch(function(){})
      .then(function(){ return post("support_tickets", ticket); })
      .then(function(res){ if (!res.ok && !rfpOk) throw new Error(res.status);
        store.remove(DRAFT); form.style.display = "none"; $("rf-nav").style.display = "none"; var x = $("rf-done"); x.style.display = "block"; x.focus(); })
      .catch(function(){ $("rf-fail").style.display = "block"; b.disabled = false; b.textContent = "この内容で送る"; });
  });

  load(); go(cur);

  // ---------------------------------------------------------------- 月額会員のお客様だけ（2026-12-17 佐藤さんの決定）。何度でも送れる
  function gate(){
    var A = window.S2D && S2D.auth, msg = $("rf-gate-msg"), btns = $("rf-gate-btns");
    var open = function(){ $("rf-gate").hidden = true; $("rf-wrap").hidden = false;
      var e = $("f-email"); if (A && A.user && A.user.email && !e.value) e.value = A.user.email; go(cur); };
    var shut = function(t){ $("rf-wrap").hidden = true; $("rf-gate").hidden = false; msg.textContent = t; btns.hidden = false; };
    if (!A) { shut("会員かどうかを確かめられませんでした。ログインしてからもう一度開いてください。"); return; }
    var check = function(){
      if (!A.user) return shut("この相談は、月額会員のお客様のみご利用可能です。会員の方はログインしてください。");
      if ((A.courses || []).length || A.member) return open();
      shut("この相談は、月額会員のお客様のみご利用可能です。会員プラン（月額1,480円）にお申し込みいただくと、何度でもご相談いただけます。");
    };
    Promise.resolve(A.ready).then(check, check);
    if (A.onChange) A.onChange(check);
  }
  gate();
})();
