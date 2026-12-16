"""宇宙機関の新しい動き（agencies/。2026-12-16 佐藤さんの依頼）

ESA・NASA・JAXA・ISRO の新しい動きを、各機関の発表（一次資料）をもとに、衛星データを使う側の見方でまとめるページと、
トップの「機関名の帯」（band）。中身は data/agencies.json（項目ごとに日付と出典を必ず付ける。数字と日付は出典で確かめたものだけ）。
機関名は文字だけで出し、ロゴは使わない。各機関と提携しているように読める書き方はしない。
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PATH = "agencies/index.html"
FIELD_LABEL = {"eo": "観測", "gnss": "測位", "com": "通信", "wx": "気象", "cross": "宇宙全般"}
# 項目の分野から、このサイトで基礎を学ぶ先（どれも第1章は無料。2026-12-17 成長の打ち手）。
# 機関の動きを読んだ人が、出てくる言葉と仕組みを出典の外国語のページでなく、ここで学べるように
NEXT = {
    "eo": ("courses/eo-basic/", "地球観測の基礎講座"),
    "gnss": ("courses/gnss-basic/", "衛星測位（GNSS・みちびき）の基礎講座"),
    "com": ("courses/satcom-basic/", "衛星通信の基礎講座"),
    "wx": ("courses/wx-basic/", "気象衛星の基礎講座"),
    "cross": ("learn/#ch01", "検定対策講座 第1章「宇宙開発の歴史と今のトレンド」"),
}


def data():
    return json.loads((ROOT / "data" / "agencies.json").read_text(encoding="utf-8"))


def jdate(d):
    y, m, dd = d.split("-")
    return f"{int(y)}年{int(m)}月{int(dd)}日"


def band(r):
    """トップの最初の画面のすぐ下に置く、機関名が小さくたくさん流れる帯（押すと agencies/ へ）。
    動きを減らす設定の人には流さない（assets/site.css の .ag-band）"""
    names = [a["name"] for a in data()["agencies"]]
    row = "".join(f"<span>{n}</span>" for n in names * 6)
    return (f'<a class="ag-band" href="{r}agencies/" aria-label="宇宙機関の新しい動き（ESA・NASA・JAXA・ISRO）を読む">'
            f'<b>宇宙機関の新しい動き</b><span class="ag-track" aria-hidden="true"><span class="ag-run">{row}{row}</span></span>'
            f'<em>読む →</em></a>')


def build(b):
    d = data()
    ag = {a["id"]: a for a in d["agencies"]}
    r = b.rel(PATH)
    items = sorted(d["items"], key=lambda x: x["date"], reverse=True)
    esc = b.esc

    def tags(it):
        ids = [it["agency"]] + it.get("with", [])
        return "".join(f'<span class="ag-tag ag-{i}">{ag[i]["name"]}</span>' for i in ids)

    def card(it):
        ids = " ".join([it["agency"]] + it.get("with", []))
        srcs = "".join(f'<li><a href="{esc(u)}" target="_blank" rel="noopener">{esc(t)}</a></li>' for t, u in it["src"])
        return (f'<article class="ag-item" data-ag="{ids}"><p class="ag-meta">{tags(it)}<time datetime="{it["date"]}">{jdate(it["date"])}</time>'
                f'<span class="ag-field">{FIELD_LABEL.get(it.get("field"), "")}</span></p>'
                f'<h3>{esc(it["title"])}</h3><p>{esc(it["body"])}</p>'
                f'<div class="ag-use"><span class="lb">使う側の見方</span><p>{esc(it["use"])}</p></div>'
                f'<p class="ag-src-h">出典</p><ul class="ag-src">{srcs}</ul>{nxt(it)}</article>')

    def nxt(it):
        n = NEXT.get(it.get("field"))
        if not n:
            return ""
        src = f"course/fields/{n[0].split('/')[1]}/ch01.json" if n[0].startswith("courses/") else "course/chapters/ch01.js"
        if not (ROOT / src).exists():
            return ""
        return (f'<p class="ag-next">基礎から学ぶ　<a href="{r}{n[0]}">{esc(n[1])}</a>'
                f'<span>第1章は無料</span></p>')

    counts = {a: sum(1 for it in items if a in [it["agency"]] + it.get("with", [])) for a in ag}
    tabs = '<button type="button" class="on" data-f="">すべて</button>' + "".join(
        f'<button type="button" data-f="{i}">{a["name"]}<small>{counts[i]}</small></button>' for i, a in ag.items())
    who = "".join(f'<li><b>{a["name"]}</b>　{a["ja"]}（<a href="{a["site"]}" target="_blank" rel="noopener">公式サイト</a>）</li>' for a in d["agencies"])
    take = "".join(f'<div><h3>{esc(h)}</h3><p>{esc(t)}</p></div>' for h, t in d["takeaways"])
    lead = (f"欧州の ESA、アメリカの NASA、日本の JAXA、インドの ISRO。4つの宇宙機関のこの1年ほどの主な動きを、各機関の発表をもとに、"
            f"衛星データを使う側の見方で整理しました。{jdate(d['updated'])}更新。")
    body = b.pagehead("宇宙機関の新しい動き　ESA・NASA・JAXA・ISRO", lead, ((r, "トップ"), (f"{r}news/", "ニュース")), "Space Agencies") + f"""
<div class="narrow ag-page" style="padding-top:30px;padding-bottom:60px">
  <section class="ag-take"><h2>この1年から読み取れること</h2>{take}</section>
  <h2 class="ag-h">新しい順に読む</h2>
  <div class="ag-tabs" role="group" aria-label="機関で絞り込む">{tabs}</div>
  <div class="ag-list">{''.join(card(it) for it in items)}</div>
  <section class="ag-about"><h2>このページについて</h2>
    <p>各機関のプレスリリースと公式のページ（一次資料）をもとに、Satellite to Decision が日本語でまとめています。日付と数字は出典で確かめたものだけを書き、出典が報道のときはそう書いています。機関名は文字だけで示しています。最新の情報と正確な表現は、各機関の発表で確かめてください。</p>
    <ul>{who}</ul>
    <p>衛星データの基礎から学ぶときは <a href="{r}courses/">学ぶ</a>、業界ごとの使われ方は <a href="{r}reports/">業界・市場レポート</a>、毎日のニュースは <a href="{r}news/">ニュース</a> へ。分からない言葉は <a href="{r}ai/">サットAIに聞く</a> で質問できます。</p>
  </section>
</div>
<script>
(function(){{var t=document.querySelector('.ag-tabs');if(!t)return;
t.addEventListener('click',function(e){{var bt=e.target.closest('button');if(!bt)return;
t.querySelectorAll('button').forEach(function(x){{x.classList.toggle('on',x===bt)}});var f=bt.dataset.f;
document.querySelectorAll('.ag-item').forEach(function(a){{a.hidden=!!f&&a.dataset.ag.split(' ').indexOf(f)<0}});}});}})();
</script>"""
    desc = "ESA・NASA・JAXA・ISRO の新しい動き（打上げ、新しい衛星とデータの公開、民間への移行）を、各機関の発表をもとに出典と日付つきで整理。衛星データを使う側の見方を添えています。"
    b.pub_page(PATH, "宇宙機関の新しい動き　ESA・NASA・JAXA・ISRO", desc, body, "news/")
