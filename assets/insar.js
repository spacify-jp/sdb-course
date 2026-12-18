/* 地面の動きを調べる（InSAR。学習用の無料ツール・試作）。lab/insar/（scripts/insar.py。2026-12-19）
   当社が ASF HyP3 で作った例（assets/insar/<名前>/ の wrapped_phase.png・los_disp.png）を地図に重ねるだけ。計算はしない。 */
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var ROOT = document.body.getAttribute("data-root") || "";
  var CFG = window.INSAR || {}, EXS = CFG.examples || [];
  var map, overlay, cur = 0, layer = "phase";

  function legend(){
    var e = EXS[cur], L = $("in-legend");
    if (layer === "phase") L.innerHTML = '<i class="lg-wide in-hsv"></i> 色が1周するごとに、衛星の視線の方向で約2.8cm の動き。縞が細かく詰まっている所ほど、大きく動いています。';
    else if (layer === "disp") L.innerHTML = '<i class="lg-wide in-rdbu"></i> 青 ' + e.min + 'cm（衛星から遠ざかった）〜 赤 +' + e.max + 'cm（衛星に近づいた）。それより大きい動きは端の色のままです。' + (e.ref ? "0は、震源から離れた南の陸（かほく市・津幡町のあたり）にそろえています。" : "");
    else L.textContent = "重ねる画像を外しています。";
  }
  function stat(){
    var e = EXS[cur];
    $("in-stat").textContent = "この組で値が出ている（干渉性が保たれた）のは、表示の範囲の約" + Math.round(e.valid * 100) + "% です。海と、色の付いていない所は値がありません。";
    var q = "衛星データの学習用ツールで、Sentinel-1 の干渉SAR（InSAR）で2024年の能登半島地震の地面の動きを見ました。例は「" + e.label + "」です。干渉縞と視線の方向の変位から読み取れること、値が出ない所がある理由、国土地理院の公表と比べるときの注意点を教えてください。";
    $("in-ai").href = ROOT + "ai/?q=" + encodeURIComponent(q);
  }
  function show(){
    var e = EXS[cur];
    if (overlay) { map.removeLayer(overlay); overlay = null; }
    if (layer !== "none") {
      var b = e.bounds, png = layer === "phase" ? "wrapped_phase.png" : "los_disp.png";
      overlay = L.imageOverlay(ROOT + "assets/insar/" + e.name + "/" + png, [[b[1], b[0]], [b[3], b[2]]],
        {opacity: +$("in-op").value, interactive: false}).addTo(map);
    }
    legend(); stat();
  }
  function init(){
    if (!EXS.length) return;
    if (!window.L) { $("in-stat").textContent = "地図を読み込めませんでした。"; return; }
    var b = EXS[0].bounds;
    map = L.map("in-map").fitBounds([[b[1], b[0]], [b[3], b[2]]]);
    var att = '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>';
    var base = L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png", {maxZoom: 14, attribution: att}).addTo(map);
    var std = L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png", {maxZoom: 14, attribution: att});
    var photo = L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg", {maxZoom: 14, attribution: att});
    L.control.layers({"淡い地図": base, "地図": std, "写真": photo}, null, {position: "topright"}).addTo(map);
    L.control.scale({imperial: false}).addTo(map);
    document.querySelectorAll('input[name="in-ex"]').forEach(function(x){ x.addEventListener("change", function(){ cur = +x.value; show(); }); });
    document.querySelectorAll('input[name="in-ly"]').forEach(function(x){ x.addEventListener("change", function(){ layer = x.value; show(); }); });
    $("in-op").addEventListener("input", function(){ if (overlay) overlay.setOpacity(+$("in-op").value); });
    show();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
