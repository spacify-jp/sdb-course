"""「市場を読む」のトップと業界のページ（build.py の build_articles から呼ぶ）。

- articles/                 トップ：現場の生声と4つの問い（data/market-outlook.json）→ 業界を選ぶ → レポートに含まれるもの（事業者の地図の一部など）→ 記事の入口 → 新しいニュース（いちばん下）
- articles/industry/<id>/   業界のページ：有料パッケージ（業界別レポート）→ 無料の事例集 → 有料パッケージの無料で読める範囲
- articles/all/             記事をすべて（前の「特集記事」の一覧）
業界の分け方は data/industries.json（日本標準産業分類の大分類に準じて加工）。事業者の地図の一部は data/market-map.json。
業界ごとのレポートの見どころは data/reports/<id>-teaser.json（{"points": [...], "map": [{"name", "show", "more"}], "pages": 50}）。無ければ出さない。
"""
import json
from urllib.parse import quote

REPORT_PAGES = 50


def _j(root, p, d):
    f = root / "data" / p
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else d


def classify(arts, inds):
    """記事を業界に振り分ける。活用事例は分類（tags）と語、ニュースと市場レポートの記事は語で。1つの記事が複数の業界に入ることがある"""
    out = {i["id"]: [] for i in inds}
    for a in arts:
        text = f"{a['title']} {a.get('sub', '')} {a.get('desc', '')}"
        cats = set(a.get("cats") or a.get("tags") or [])
        for i in inds:
            if cats & set(i.get("tags", [])) or any(w in text for w in i.get("words", [])):
                out[i["id"]].append(a)
    return out


def build(b, arts, acard):
    esc, rel, pub_page, pagehead, ico = b.esc, b.rel, b.pub_page, b.pagehead, b.ico
    indj = _j(b.ROOT, "industries.json", {"items": []})
    inds = indj["items"]
    guides_all = indj.get("guides_all", [])
    mmap = _j(b.ROOT, "market-map.json", {"groups": []})["groups"]
    reps = {it["id"]: it for it in _j(b.ROOT, "reports.json", {"items": []}).get("items", [])}
    by = classify(arts, inds)
    cases = {i: [a for a in v if a["kind"] == "cases"] for i, v in by.items()}
    news = [a for a in arts if a["kind"] == "news"]

    def status(iid):
        it = reps.get(iid)
        if it and it.get("ready"):
            return "gold", "レポートあり"
        if it:
            return "gray", "レポート制作中"
        return "line", "レポート打ち上げ準備中"

    def teaser(iid):
        return _j(b.ROOT, f"reports/{iid}-teaser.json", None)

    def map_html(groups, r, label=True):
        cells = []
        for g in groups:
            names = "".join(f'<li>{esc(n)}</li>' for n in g.get("show", []))
            more = '<li class="mm-more" aria-label="ほかの事業者はレポートに掲載"><span>■■■■■</span><span>■■■■</span><span>■■■■■■</span></li>' if g.get("more") else ""
            cells.append(f'<div class="mm-g"><b>{esc(g["name"])}</b><ul>{names}{more}</ul></div>')
        lab = '<p class="mm-label"><span class="tag gold">これが市場レポートに含まれています</span>ここに出しているのは一部です。各業界のレポートには、その業界の事業者を種類ごとにすべて載せた地図が入ります。</p>' if label else ""
        return f'{lab}<div class="mm">{"".join(cells)}</div>'

    INCLUDES = [
        ("map", "業界の事業者の地図", "衛星の会社、データの窓口、解析の会社、業界向けのサービスまで、種類ごとに一覧で。調べないと網羅できない部分です"),
        ("chart", "市場の大きさと動き", "公的な統計と各社の発表から、業界での使われ方と伸びを数字で"),
        ("list", "使い道と事例の一覧", "どの判断に使えるか、国内外の事例を、効果と限界まで"),
        ("yen", "価格の目安と調達の進め方", "データの価格の幅、発注の流れ、社内で通すときの注意点"),
    ]

    def thumb(kind):
        """レポートの見た目のイメージ（中身は架空の図形で、さらにぼかしている。本文の文字や数字は入れない）"""
        N, B, G, L, P = "#12314f", "#1f5f99", "#e0a21b", "#d6dfe9", "#eef2f7"
        bar = lambda x, y, w, c=L, h=6: f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{h/2}" fill="{c}"/>'
        if kind == "map":
            g = ""
            for i in range(4):
                for j in range(2):
                    x, y = 14 + i * 74, 22 + j * 52
                    g += f'<rect x="{x}" y="{y}" width="66" height="44" rx="6" fill="#fff" stroke="{L}"/>' + bar(x + 6, y + 6, 34, B, 5)
                    g += "".join(f'<rect x="{x + 6 + k * 20}" y="{y + 18}" width="16" height="9" rx="3" fill="{[G, B, N][k % 3]}" opacity=".55"/>' for k in range(3))
                    g += "".join(f'<rect x="{x + 6 + k * 20}" y="{y + 30}" width="16" height="9" rx="3" fill="{L}"/>' for k in range(3))
            body = bar(14, 8, 120, N, 7) + g
        elif kind == "chart":
            hs = [22, 30, 28, 40, 48, 58, 70, 84]
            body = bar(14, 8, 110, N, 7) + f'<line x1="24" y1="122" x2="300" y2="122" stroke="{L}"/>' + "".join(
                f'<rect x="{34 + i * 32}" y="{122 - h}" width="18" height="{h}" rx="3" fill="{B if i < 6 else G}"/>' for i, h in enumerate(hs)) + \
                '<polyline points="43,96 75,90 107,92 139,80 171,72 203,62 235,50 267,36" fill="none" stroke="#b4432f" stroke-width="2.5"/>'
        elif kind == "list":
            rows = ""
            for i in range(6):
                y = 26 + i * 17
                rows += f'<rect x="14" y="{y - 3}" width="292" height="15" fill="{P if i % 2 else "#fff"}"/>' + bar(20, y + 1, 70, B) + bar(100, y + 1, 110) + \
                    f'<rect x="222" y="{y}" width="30" height="8" rx="4" fill="{["#1a7f52", G, "#b4432f"][i % 3]}" opacity=".7"/>' + bar(262, y + 1, 36)
            body = bar(14, 8, 130, N, 7) + rows
        elif kind == "yen":
            body = bar(14, 8, 120, N, 7) + "".join(
                bar(20, 30 + i * 16, 50) + f'<rect x="{90 + i * 14}" y="{28 + i * 16}" width="{70 + i * 18}" height="10" rx="5" fill="{G}" opacity=".75"/>' for i in range(4)) + \
                "".join(f'<rect x="{18 + i * 74}" y="100" width="60" height="22" rx="6" fill="#fff" stroke="{B}"/>' + bar(26 + i * 74, 108, 44, L) +
                        (f'<path d="M{80 + i * 74} 111 l10 0 m-4 -4 l4 4 l-4 4" stroke="{B}" stroke-width="2" fill="none"/>' if i < 3 else "") for i in range(4))
        else:
            body = bar(14, 8, 90, N, 7) + "".join(
                f'<circle cx="22" cy="{31 + i * 13}" r="4" fill="{B}"/>' + bar(32, 28 + i * 13, 150 + (i * 37) % 110) + bar(32 + 160 + (i * 37) % 110 + 6, 28 + i * 13, 30, "#9cc0e4") for i in range(7))
        return (f'<svg class="inc-img" viewBox="0 0 320 132" role="img" aria-label="レポートの見た目のイメージ（ぼかし入り）">'
                f'<defs><filter id="bl-{kind}"><feGaussianBlur stdDeviation="2.2"/></filter></defs>'
                f'<rect width="320" height="132" fill="{P}"/><g filter="url(#bl-{kind})">{body}</g>'
                f'<rect x="232" y="104" width="80" height="20" rx="10" fill="{N}" opacity=".85"/><text x="272" y="118" text-anchor="middle" font-size="11" fill="#fff">イメージ</text></svg>')

    def includes_html():
        items = "".join(f'<li>{thumb(k)}<b>{esc(t)}</b><span>{esc(d)}</span></li>' for k, t, d in INCLUDES)
        return f"""<ul class="inc">{items}</ul>
<p class="inc-ai"><b>約{REPORT_PAGES}ページ。あなたの AI へのインプットになります。</b>本文はテキストでも保存でき、ChatGPT や Claude などに読み込ませて、自社向けの企画や比較表づくりの下調べに使えます（ご自身の利用の範囲で。<a href="{{r}}terms/#report">利用規約 第14条の4</a>）。</p>"""

    def outlook_html(r):
        """飽和・チャンス・成長・夢と現実の4つの問い（data/market-outlook.json。数字は出典を開いて確かめたものだけ）"""
        o = _j(b.ROOT, "market-outlook.json", None)
        if not o:
            return ""
        srcs = o["sources"]
        order = []
        for q in o["qs"]:
            order += [k for k in q["src"] if k not in order]
        num = {k: i + 1 for i, k in enumerate(order)}
        cards = "".join(
            f'<div class="ol-q"><span class="ol-n">問い{n}</span><h3>{esc(q["q"])}</h3><p class="ol-a">{esc(q["a"])}</p>'
            f'<ul>{"".join(f"<li>{esc(x)}</li>" for x in q["facts"])}</ul>'
            f'<p class="ol-src">出典 {"、".join(f"[{num[k]}]" for k in q["src"])}</p></div>'
            for n, q in enumerate(o["qs"], 1))
        refs = "".join(f'<li>[{num[k]}] <a href="{esc(srcs[k]["url"])}" target="_blank" rel="noopener">{esc(srcs[k]["t"])}</a>（{esc(srcs[k]["checked"])} に確認）</li>' for k in order)
        return f"""<section class="sec ol"><div class="wrap">
<p class="eyebrow">Market Outlook</p><h2 style="margin:0 0 6px">{esc(o["title"])}</h2>
<p style="color:var(--muted);margin:0 0 18px">{esc(o["lead"])}</p>
<div class="ol-grid">{cards}</div>
<p class="ol-sum">{esc(o["sum"])}</p>
<details class="ol-refs"><summary>出典の一覧（{len(order)}件）</summary><ol>{refs}</ol>
<p>市場の大きさは、調べる会社ごとに数える範囲が違います。可能性の推計と、いまの売上の数字を混ぜずに読んでください。特定の会社をすすめるものではありません（<a href="{r}about/#policy">中立性の方針</a>）。</p></details>
</div></section>"""

    css = """<style>
.ind-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.ind{display:flex;flex-direction:column;gap:6px;background:#fff;border:1px solid var(--line);border-radius:var(--r2);padding:16px 16px 14px;text-decoration:none;color:var(--ink)}
.ind:hover{border-color:#b9cde2;box-shadow:0 6px 20px rgba(18,49,79,.08)}
div.ind{position:relative}
.ind .ind-link{color:inherit;text-decoration:none}
.ind .ind-link::after{content:"";position:absolute;inset:0;border-radius:inherit}
div.ind:hover b{color:var(--main)}
.ind .meta{flex-wrap:wrap}
.btn-report{position:relative;z-index:1;display:inline-flex;align-items:center;min-height:32px;padding:4px 14px;border-radius:var(--r);background:#d9640a;color:#fff;font-weight:700;font-size:13px;text-decoration:none;white-space:nowrap}
.btn-report:hover{background:#b85206;color:#fff}
.ind .jsic{font-size:12px;color:var(--muted)}
.ind b{font-size:17px}
.ind p{margin:0;font-size:13.5px;color:var(--muted);line-height:1.6;flex:1}
.ind .meta{display:flex;gap:8px;align-items:center;font-size:12.5px;color:var(--muted)}
.mm{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.mm-g{background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px}
.mm-g b{display:block;font-size:13px;color:var(--navy,#12314f);margin-bottom:6px}
.mm-g ul{list-style:none;margin:0;padding:0;font-size:13px;line-height:1.8}
.mm-more span{display:block;color:#c9d3de;filter:blur(2px);user-select:none;letter-spacing:-1px}
.mm-label{font-size:13.5px;color:var(--muted);margin:0 0 12px}
.mm-label .tag{margin-right:8px}
.inc{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.inc li{background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px 14px}
.inc-img{display:block;width:100%;height:auto;aspect-ratio:320/132;border-radius:6px;margin:0 0 10px;border:1px solid var(--line)}
.inc li b{display:block;margin-bottom:2px}
.inc li span{font-size:13.5px;color:var(--muted)}
.inc-ai{margin:14px 0 0;padding:14px 16px;border-left:4px solid var(--gold);background:#fff8e6;border-radius:6px;font-size:14.5px}
.pkg{border:2px solid var(--gold);border-radius:var(--r2);padding:20px;background:#fff}
.more-cases{margin-top:14px}
.more-cases>summary{cursor:pointer;display:inline-block;padding:12px 18px;border:1px solid var(--navy,#12314f);border-radius:999px;background:#fff;color:var(--navy,#12314f);font-weight:700;font-size:15px;list-style:none}
.more-cases>summary::-webkit-details-marker{display:none}
.more-cases[open]>summary{display:none}
.step-h{display:flex;gap:10px;align-items:baseline;margin:0 0 14px}
.step-h .n{font-size:12px;color:#fff;background:var(--navy,#12314f);border-radius:999px;padding:2px 10px}
.ol-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.ol-q{background:#fff;border:1px solid var(--line);border-top:4px solid var(--main,#1f5f99);border-radius:var(--r2);padding:16px 18px}
.ol-q h3{margin:4px 0 6px;font-size:18px;color:var(--navy,#12314f)}
.ol-n{font-size:12px;color:#fff;background:var(--navy,#12314f);border-radius:999px;padding:2px 10px}
.ol-a{margin:0 0 8px;font-weight:700;color:#8a5a00;background:#fff8e6;border-radius:6px;padding:8px 10px;font-size:15px}
.ol-q ul{margin:0;padding-left:20px;font-size:14px;line-height:1.75}
.ol-q li{margin-bottom:6px}
.ol-src{margin:6px 0 0;font-size:12.5px;color:var(--muted)}
.ol-sum{margin:16px 0 0;padding:14px 16px;border-left:4px solid var(--gold);background:#fff;border-radius:6px;font-size:15px}
.ol-refs{margin-top:12px;font-size:13.5px}
.ol-refs summary{cursor:pointer;color:var(--main,#1f5f99)}
.ol-refs ol{list-style:none;padding-left:0}
.ol-refs p{color:var(--muted)}
@media(max-width:860px){.ol-grid{grid-template-columns:1fr}.ind-grid{grid-template-columns:1fr 1fr}.mm{grid-template-columns:1fr 1fr}.inc{grid-template-columns:1fr}}
@media(max-width:560px){.ind-grid{grid-template-columns:1fr}}
</style>"""

    # トップ
    path = "articles/index.html"; r = rel(path)
    cards = []
    for i in inds:
        tg, st = status(i["id"])
        rp = reps.get(i["id"])
        # レポートがある業界は、バッジの代わりにレポートへ飛ぶボタン（2026-12-10）。カード全体は業界のページへのリンクのまま
        side = (f'<a class="btn-report" href="{r}reports/{esc(i["id"])}/">レポートを観る</a>' if rp and rp.get("ready")
                else f'<span class="tag {tg}">{st}</span>')
        cards.append(f'<div class="ind"><span class="jsic">大分類 {esc(i["jsic"])}</span><b><a class="ind-link" href="{r}articles/industry/{i["id"]}/">{esc(i["name"])}</a></b>'
                     f'<p>{esc(i["lead"])}</p><span class="meta"><span>活用事例 {len(cases[i["id"]])}件</span>{side}</span></div>')
    newsc = "".join(acard(a, r) for a in news[:6])
    ncases = sum(1 for a in arts if a["kind"] == "cases")
    # 「現場の生声を集めました」（2026-12-16 佐藤さんの依頼。転職の前に、市場の現場の答えを知りたかった）。
    # 声は、導入した会社・自治体が公表した結果と限界（活用事例）と、実務者への聞き取りの調査。当社が聞き取ったものではないので、出どころを添える
    lead = (f"<b style=\"color:#f3c35a;font-size:1.12em\">市場の、現場の生声を集めました。</b>衛星データを実際に使った会社・自治体が公表した結果と、うまくいかなかったところ（活用事例 {ncases}件）、"
            "使う側の実務者への聞き取りの調査、市場の数字を、出典つきでまとめています。"
            "社内に先輩がいなくても、他社の使い方から学べます。業界を選ぶと、レポート、無料の活用事例、無料で読める範囲の順に見られます。")
    body = css + pagehead("市場を読む", lead, ((r, "トップ"), (f"{r}reports/", "業界・市場レポート")), "Market", team=True) + outlook_html(r) + f"""
<section class="sec"><div class="wrap">
<div class="row between" style="margin-bottom:14px"><h2 style="margin:0">業界から選ぶ</h2><span style="font-size:13px;color:var(--muted)">業界の分け方は、日本標準産業分類（大分類）に準じて加工しています</span></div>
<div class="ind-grid">{"".join(cards)}</div>
</div></section>
<section class="sec alt"><div class="wrap">
<p class="eyebrow">Industry Report</p><h2 style="margin:0 0 6px">業界別レポートに含まれるもの</h2>
<p style="color:var(--muted);margin:0 0 18px">業界ごとに約{REPORT_PAGES}ページ。調べないと網羅的にはわからないことを、出典つきでまとめています。</p>
<h3 style="font-size:17px;margin:0 0 10px">衛星データの事業者の地図（一部）</h3>
{map_html(mmap, r)}
<h3 style="font-size:17px;margin:26px 0 10px">レポートの中身</h3>
{includes_html().replace("{r}", r)}
<p class="row" style="gap:8px;flex-wrap:wrap;margin-top:16px"><a class="btn gold" href="{r}reports/">料金と申し込み</a><a class="btn line" href="{r}waitlist/?p=report">最初の業界ができたら知らせてもらう</a></p>
</div></section>
<section class="sec"><div class="wrap">
<h2 style="margin:0 0 14px">読みものから探す</h2>
<div class="ind-grid">
<a class="ind" href="{r}articles/cases/"><b>活用事例（現場の生声）</b><p>衛星データを業務で使った会社・自治体の結果を、限界と費用まで。</p><span class="meta">{ncases}件</span></a>
<a class="ind" href="{r}articles/reports/"><b>市場レポート（記事）</b><p>分野ごとの市場と事例の整理。前半を公開しています。</p><span class="meta">{sum(1 for a in arts if a["kind"] == "reports")}件</span></a>
<a class="ind" href="{r}videos/"><b>動画</b><p>講義と活用事例を、動画でも。</p><span class="meta">YouTube</span></a>
</div>
<p style="margin-top:14px"><a href="{r}articles/all/">記事をすべて見る →</a></p>
</div></section>
<section class="sec alt"><div class="wrap">
<div class="row between" style="margin-bottom:14px"><h2 style="margin:0;font-size:19px">新しいニュース</h2><a href="{r}articles/news/">ニュースをすべて見る →</a></div>
<div class="cards">{newsc}</div>
</div></section>"""
    pub_page(path, "市場を読む", "衛星データの市場の現場の生声と数字。飽和しているか、チャンスはあるか、成長するか、夢と現実を出典つきで。どの業界の、どの判断に使われているか、業界別レポート、活用事例、ニュースの解説も。", body, "articles/")

    # 国や公的機関の無料の手引き（2026-12-16 成長の打ち手）。社内に聞ける人がいない担当者が、
    # 国の手引きを見つけられず、見つけても講座とつながらなかった。事実は data/industries.json の guides に、開いて確かめたものだけ
    def guides_html(gs):
        if not gs:
            return ""
        lis = "".join(
            f'<li style="margin-bottom:12px"><a href="{esc(g["url"])}" target="_blank" rel="noopener">{esc(g["t"])}</a>'
            f'<br><span style="font-size:13px;color:var(--muted)">{esc(g["by"])}、{esc(g["date"])}。PDF、無料</span>'
            f'<br><span style="font-size:14px">{esc(g["note"])}</span></li>' for g in gs)
        return ('<div class="step-h" style="margin-top:30px"><span class="n">4</span><h2 style="margin:0">国や公的機関の無料の手引き</h2></div>'
                '<p style="font-size:14px">職場に聞ける人がいないときに、この業界の担当者が手元に置ける、国や公的機関の無料の資料です。'
                '出どころは発行元のページで、当サイトが作ったものではありません。最新の版は発行元で確かめてください。</p>'
                f'<ul style="padding-left:20px">{lis}</ul>')

    # 業界のページ
    for i in inds:
        iid = i["id"]
        path = f"articles/industry/{iid}/index.html"; r = rel(path)
        rp = reps.get(iid)
        tz = teaser(iid)
        tg, st = status(iid)
        if rp and rp.get("ready"):
            # 目的ごとにボタンを分ける（1つのボタンに料金を全部書くと、スマホで画面からはみ出していた。2026-12-10）
            acts = (f'<a class="btn gold" href="{r}my/plan/">会員プランで読む（月額1,480円・全講座見放題）</a>'
                    f'<a class="btn line" href="{r}business/?plan=explain&amp;item=report_corp&amp;about={quote(i["name"])}#quote">法人プランの見積もりを依頼する</a>'
                    f'<a class="btn line" href="{r}reports/read/?id={esc(iid)}">本文を読む（会員の方）</a>'
                    '<p class="note">料金は税込です。会員プランは公開中のレポートをすべて読めて、全講座・PDF版・サットAIも使えます。いつでも解約できます。法人プランは社内で共有できる版で、お見積もりです。</p>')
            if rp.get("free"):   # その業界で働く人は、名乗って全文を受け取れる（2026-12-16。scripts/reports.py の reports/request/）
                acts = (f'<a class="btn gold" href="{r}reports/request/?id={esc(iid)}">{esc(rp["free"]["who"])}は、全文を無料で受け取れます</a>'
                        + acts.replace('class="btn gold"', 'class="btn line"', 1))
        else:
            acts = (f'<a class="btn gold" href="{r}waitlist/?p=report-{esc(iid)}">できたら知らせてもらう（予約）</a>'
                    f'<a class="btn line" href="{r}reports/">料金を見る</a>')
        pts = ""
        if tz and tz.get("points"):
            pts = '<h3 style="font-size:16px;margin:16px 0 8px">このレポートでわかること</h3><ul>' + "".join(f"<li>{esc(p)}</li>" for p in tz["points"]) + "</ul>"
        mp = ""
        if tz and tz.get("map"):
            mp = '<h3 style="font-size:16px;margin:18px 0 8px">この業界の事業者の地図（一部）</h3>' + map_html(tz["map"], r)
        pages = (tz or {}).get("pages", REPORT_PAGES)
        cs = cases[iid]
        csh = f'<div class="cards">{"".join(acard(a, r) for a in cs[:9])}</div>' if cs else '<p style="color:var(--muted)">この業界の事例は、これから足していきます。</p>'
        # 「すべて見る」で全業界の一覧へ飛ぶと、自分の業界の残りの事例を探せなかった（2026-12-13 成長の打ち手）。
        # 10件目からは、このページの中で開いて読めるようにする
        more = (f'<details class="more-cases"><summary>{esc(i["name"])}の事例を、あと{len(cs) - 9}件見る</summary>'
                f'<div class="cards" style="margin-top:12px">{"".join(acard(a, r) for a in cs[9:])}</div></details>'
                f'<p style="margin-top:12px;font-size:14px"><a href="{r}articles/cases/">ほかの業界も含めた活用事例の一覧 →</a></p>') if len(cs) > 9 else ""
        sm = b.ROOT / "data" / "reports" / f"{iid}-summary.html"
        if sm.exists():
            free = f'<p>レポートのうち、要点をまとめた要約版（8ページほど）は無料で読めます。</p><p><a class="btn line" href="{r}reports/{esc(iid)}/">無料の要約版を読む</a></p>'
        else:
            free = (f'<p>レポートができたら、要点をまとめた要約版（8ページほど）をここで無料で公開します。本文のうち、無料で読めるのは次の範囲です。</p>'
                    '<table><thead><tr><th>中身</th><th>無料</th><th>レポート</th></tr></thead><tbody>'
                    '<tr><td>業界の要点と、衛星データでわかること</td><td>○</td><td>○</td></tr>'
                    '<tr><td>事業者の地図</td><td>一部</td><td>すべて</td></tr>'
                    '<tr><td>市場の大きさと動き（数字と出典）</td><td>要点だけ</td><td>○</td></tr>'
                    '<tr><td>事例の一覧（効果と限界）</td><td>上の無料の事例集</td><td>国内外をまとめて</td></tr>'
                    '<tr><td>価格の目安と調達の進め方</td><td>－</td><td>○</td></tr>'
                    '<tr><td>テキストでの保存（AI に読ませる用）</td><td>－</td><td>○</td></tr>'
                    '</tbody></table>'
                    f'<p><a href="{r}waitlist/?p=report-{esc(iid)}">要約版ができたら知らせてもらう</a></p>')
        body = css + pagehead(i["name"], i["lead"], ((r, "トップ"), (f"{r}reports/", "業界・市場レポート"), (f"{r}articles/", "市場を読む"), ("", i["name"])), f"Industry ・ 大分類 {i['jsic']}", team=True) + f"""
<section class="sec"><div class="narrow">
<div class="step-h"><span class="n">1</span><h2 style="margin:0">業界別レポート（有料）</h2><span class="tag {tg}">{st}</span></div>
<div class="pkg">
<p style="margin:0 0 6px"><b>{esc(i["name"])}の衛星データ利活用レポート</b>（約{pages}ページ）</p>
<p style="margin:0;color:var(--muted);font-size:14px">この業界で衛星データが使われる判断、事業者の地図、市場の動き、価格の目安と進め方を、出典つきでまとめます。</p>
{pts}{mp}
<h3 style="font-size:16px;margin:18px 0 8px">レポートの中身</h3>
{includes_html().replace("{r}", r)}
<div class="acts">{acts}</div>
</div>
</div></section>
<section class="sec alt"><div class="wrap">
<div class="step-h"><span class="n">2</span><h2 style="margin:0">無料の活用事例集</h2><span style="font-size:13px;color:var(--muted)">{len(cs)}件</span></div>
{csh}{more}
</div></section>
<section class="sec"><div class="narrow">
<div class="step-h"><span class="n">3</span><h2 style="margin:0">レポートのうち、無料で読める範囲</h2></div>
<div class="prose">{free}</div>
{guides_html(i.get("guides", []) + guides_all)}
<p style="font-size:13px;color:var(--muted);margin-top:18px">業界の分け方は、日本標準産業分類（大分類 {esc(i["jsic"])}）に準じて加工しています。特定の事業者をすすめるものではありません（<a href="{r}about/#policy">中立性の方針</a>）。</p>
</div></section>"""
        pub_page(path, f"{i['name']}｜市場を読む", i["lead"], body, "articles/")
