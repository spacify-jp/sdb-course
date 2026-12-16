// 記事・講座のページから「AI に聞く」（2026-12-14 佐藤さんの依頼「各ニュースや記事のページに、AIに聞くボタンを作って」）。
// ボタンは ai/?about=<ページの場所>&t=<題名>&k=<種類> へ飛ぶ。ai/ では入力欄の上に「記事『…』について質問する ×」の札が付き、
// AI はそのページの内容を先に使って答える（Edge Function ai-chat の about）。札の × で外すと、ふだんの「何でも聞ける」に戻る。
// 公開側の記事のボタンは scripts/build.py の ask_ai が書く。学習画面のボタンは learn/engine.js の askAI が S2DAsk.href を使う。
// このファイルは、長いページの右下の小さな「AI に聞く」（.ask-ai-fab）を、本文のボタンが画面に見えていないときだけ出す。
(function(){
  "use strict";
  // ページの場所は、サイトのいちばん上からの相対（articles/news/…/、learn/#ch03/s2 など）。ai-chat の ABOUT_RE と同じ決まり
  const OK = /^[A-Za-z0-9][A-Za-z0-9_\-\/]*(\?id=[a-z0-9\-]+)?(#[A-Za-z0-9_\-\/]+)?$/;
  function href(root, url, title, kind){
    if (!OK.test(url || "") || url.length > 200) return root + "ai/";
    const p = new URLSearchParams({about: url, t: String(title || "").slice(0, 120)});
    if (kind) p.set("k", kind);
    return root + "ai/?" + p.toString();
  }
  window.S2DAsk = {href, ok: u => OK.test(u || "") && u.length <= 200};

  function fab(){
    const f = document.querySelector(".ask-ai-fab");
    if (!f || !("IntersectionObserver" in window)) return;
    const inline = [...document.querySelectorAll(".ask-ai")];
    const seen = new Set();
    let past = false;   // 見出しの下のボタンを読み過ぎたか
    const paint = () => {
      const long = document.documentElement.scrollHeight > innerHeight * 2.2;
      f.classList.toggle("show", long && past && seen.size === 0);
    };
    const io = new IntersectionObserver(es => {
      es.forEach(e => {
        if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target);
        if (e.target === inline[0]) past = !e.isIntersecting && e.boundingClientRect.top < 0;
      });
      paint();
    });
    inline.forEach(b => io.observe(b));
    addEventListener("resize", paint, {passive: true});
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fab); else fab();
})();
