// 私たちについて：スクロールで現れる動きと、数字のカウントアップ（動きを減らす設定の人には動かさない）
// #course で来たら、注意書きの折りたたみを開く
(function () { var d = document.getElementById("course"); if (d && location.hash === "#course") d.open = true; })();
(function () {
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var els = document.querySelectorAll(".rv");
  function count(el) {
    var to = +el.getAttribute("data-to"), t0 = null;
    if (reduce || !to) return;
    function step(t) { if (!t0) t0 = t; var p = Math.min((t - t0) / 900, 1); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); }
    el.textContent = "0"; requestAnimationFrame(step);
  }
  if (reduce || !("IntersectionObserver" in window)) { els.forEach(function (e) { e.classList.add("in"); }); return; }
  document.documentElement.classList.add("rv-on");
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      var n = e.target.querySelector(".ab-num"); if (n) count(n);
      io.unobserve(e.target);
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
  els.forEach(function (e) { io.observe(e); });
})();
