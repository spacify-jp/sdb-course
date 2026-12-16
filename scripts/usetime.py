"""衛星データの使いどきカレンダー（articles/calendar/。2026-12-16 佐藤さんの決定）。

解析事業の実証から、業界ごとに衛星データを「いつ使うか」を月ごとに並べる。
- 中身は data/usage-calendar.json。色は衛星の種類（field。eo 地球観測・gnss 衛星測位・wx 気象衛星・com 衛星通信）
- 画面は assets/usetime.js。いちばん上に年（2026年など、その年を自動で）と1〜12月のタブ、その下に業界のタブ。
  選ぶと、その業界の使い道がカードで出る。PC で年を選んだときは、業界別・使い道別を切り替えられる表も出す
- sample が true のあいだは見本。ページは検索に出さず（noindex）、メニューにも載せない。上に「見本」の帯を出す
"""
import json

FIELD_NAMES = {"eo": "地球観測", "gnss": "衛星測位", "wx": "気象衛星", "com": "衛星通信"}


def load(root):
    f = root / "data" / "usage-calendar.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else None


def ready(root):
    """実証の中身が入っていて、見本でないとき True（メニューに載せてよい）"""
    d = load(root)
    return bool(d and d.get("items") and not d.get("sample"))


def build(b):
    d = load(b.ROOT)
    if not d or not d.get("items"):
        return
    path = "articles/calendar/index.html"
    r = b.rel(path)
    sample = bool(d.get("sample"))
    data = {"sample": sample, "industries": d.get("industries") or [], "uses": d.get("uses") or [],
            "fields": FIELD_NAMES, "items": d["items"]}
    flag = ('<div class="ut-flag"><b>見本</b>　この中身は形を決めるための仮の例で、実証の結果ではありません</div>' if sample else "")
    body = f"""{b.pagehead("衛星データの使いどきカレンダー", "時期と業界を選ぶと、衛星データの使い道が出ます。色は衛星の種類（地球観測・衛星測位・気象衛星・衛星通信）です。",
                       crumbs=((r, "トップ"), (r + "reports/", "業界・市場レポート"), (r + "articles/", "市場を読む"), ("", "使いどきカレンダー")), eyebrow="Calendar")}
{flag}
<section class="sec ut-sec"><div class="wrap">
<div class="ut-tabs"><div class="ut-row ut-months" id="ut-m" role="tablist" aria-label="年と月"></div>
<div class="ut-row ut-inds" id="ut-i" role="tablist" aria-label="業界"></div></div>
<div id="ut-out" aria-live="polite"><noscript><p>このカレンダーは JavaScript を使います。</p></noscript></div>
<p class="ut-more">もっと詳しく知りたいときは、<a href="{r}articles/">業界から活用事例を探す</a>か、<a href="{r}ai/">AI に聞く</a>で質問できます。</p>
</div></section>
<script>window.USETIME = {json.dumps(data, ensure_ascii=False)};</script>"""
    extra = f'<link rel="stylesheet" href="{r}assets/usetime.css">\n' + ('<meta name="robots" content="noindex">\n' if sample else "")
    b.pub_page(path, "衛星データの使いどきカレンダー",
               "業界ごとに、衛星データを使う時期を月ごとに並べた早見表。地球観測・衛星測位・気象衛星・衛星通信の使い道を、時期と業界から探せます。",
               body, "articles/", extra_head=extra, scripts=("assets/usetime.js",))
