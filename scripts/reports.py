"""業界別 衛星データ利活用レポートと、予約・待機リストのページ（build.py から呼ぶ）。

- reports/            レポートの一覧（個人は会員プラン 月額1,480円に含む〔2026-12-15〕。法人版は見積り）
- reports/world/ ほか  配れる無料レポート（2026-12-17。だれでも読めて PDF をダウンロードできる。週1本。一覧は data/free-reports.json、
                      本文は data/reports/free/<id>.html、PDF は scripts/free_report_pdf.mjs で assets/dl/ に作る。手順は docs/free-reports.md）
- reports/free/       無料レポートの一覧（新しい順）
- reports/<id>/       無料の要約版（data/reports/<id>-summary.html があるときだけ）
- reports/read/?id=   本文を読む（会員か、前にそのレポートを買った人。本文は Supabase の course_files にだけある）
- shop/pdf/           検定対策講座の本の PDF 版（会員プランに含む〔2026-12-15〕。会員がこのページで受け取り、透かし入りの PDF をメールとこのページで受け取る）
- waitlist/?p=<id>    予約・待機リスト（開発線の「10〜30人で検証」。data/waitlist.json の商品だけ受け付ける）
中身の一覧は data/reports.json と data/waitlist.json。レポートの本文はこのリポジトリに置かない。
"""
import json
import re


def load(root):
    def j(p, d):
        f = root / "data" / p
        return json.loads(f.read_text(encoding="utf-8")) if f.exists() else d
    return j("reports.json", {"items": []}), j("waitlist.json", {"items": []})


def free_box(r, it):
    """その業界で働く人が、名乗って全文を受け取る入口（data/reports.json の free。2026-12-16）"""
    from html import escape as esc
    f = it.get("free")
    if not f or not it.get("ready"):
        return ""
    return (f'<section class="panel" style="margin-top:24px;border:2px solid #e0a21b"><h3 style="margin:0 0 6px">{esc(f["who"])}へ</h3>'
            '<p style="margin:0 0 10px">無料の登録（メールアドレスだけ）と会社名で、このレポートの全文を読み、PDFで保存できます。</p>'
            f'<p style="margin:0"><a class="btn gold" href="{r}reports/request/?id={esc(it["id"])}">全文を無料で受け取る</a></p></section>')


# 国・地域の比較表（横に長い表）はスマホで横に動かして読むので、左の「課題」の列を止め、日本の列に色を付ける（2026-12-17 成長の打ち手）
MATRIX_HINT = '<p class="matrix-hint">表は横に動かせます。左の「課題」の列は止まったままで、日本の列には色を付けています。</p>'
FREE_LIST = "reports/free/"


def free_reports(b, all_=False):
    """配れる無料レポート（data/free-reports.json）。公開（published）で本文のあるものだけ、新しい順。draft はサイトに出さない"""
    f = b.ROOT / "data" / "free-reports.json"
    items = json.loads(f.read_text(encoding="utf-8")).get("items", []) if f.exists() else []
    items = [it for it in items if (all_ or it.get("status") == "published") and (b.ROOT / "data" / "reports" / "free" / f"{it['id']}.html").exists()]
    return sorted(items, key=lambda it: it.get("date", ""), reverse=True)


def build_free(b, scripts, it):
    """無料レポート1本のページ（2026-12-17 佐藤さんの依頼「レポート化して」「ダウンロード可能にして。誰でも」）。登録なしで読めて、PDF も落とせる"""
    esc, rel = b.esc, b.rel
    src = (b.ROOT / "data" / "reports" / "free" / f"{it['id']}.html").read_text(encoding="utf-8")
    title, base = it["title"], it["path"]
    path = base + "index.html"; r = rel(path)
    pdf = it.get("pdf", "")
    has_pdf = bool(pdf) and (b.ROOT / pdf).exists()
    # サットAIに聞く（ほかの記事・レポートと同じ。2026-12-17 成長の打ち手）
    ai_top = b.ask_ai(r, base, title, "レポート")
    ai_end = b.ask_ai(r, base, title, "レポート", fab=True)
    dl = (f'<a class="btn gold" href="{r}{pdf}" download>PDFをダウンロード（無料・登録なし）</a>' if has_pdf else "")
    # 最後の見出し（参考資料）へ飛べるようにする
    hs = re.findall(r"<h2>([^<]*参考資料[^<]*)</h2>", src)
    refs = ""
    if hs:
        src = src.replace(f"<h2>{hs[-1]}</h2>", f'<h2 id="refs">{hs[-1]}</h2>', 1)
        refs = '<a class="btn line" href="#refs">参考資料へ</a>'
    src = src.replace('<table class="matrix">', MATRIX_HINT + '<table class="matrix">')
    nx = it.get("next") or {}
    links = "".join(f'<a class="btn line" href="{r}{esc(u)}">{esc(t)}</a>' for u, t in nx.get("links", []))
    d = it.get("date", "")
    when = f"{d[:4]}年{int(d[5:7])}月" if len(d) >= 7 else ""
    body = b.pagehead(title, it.get("lead", ""), ((r, "トップ"), (f"{r}reports/", "業界・市場レポート"), (f"{r}{FREE_LIST}", "無料レポート")), "Report") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px">
<p class="row" style="gap:8px;flex-wrap:wrap;margin:0 0 22px">{dl}{refs}</p>
{ai_top}
<p style="font-size:13px;color:var(--muted);margin:0 0 18px">Satellite to Decision 編集部　{when}時点。だれでも読めて、PDFは社内での共有や印刷にもお使いいただけます。</p>
<article class="prose">{src}</article>
{ai_end}
<section class="panel" style="margin-top:24px">{f'<p style="margin:0 0 10px">{esc(nx["text"])}</p>' if nx.get("text") else ""}
<p class="row" style="gap:8px;flex-wrap:wrap;margin:0">{dl}{links}<a class="btn line" href="{r}{FREE_LIST}">ほかの無料レポート</a><a class="btn line" href="{r}feedback/?from=report-{esc(it['id'])}">このレポートへのご意見</a></p></section></div>"""
    b.pub_page(path, title, it.get("desc") or it.get("lead", ""), body, "reports/", page="reports", scripts=scripts + ("assets/ask-ai.js",))


def free_cards(b, r, items):
    return "".join(b.lt_card(r, it["path"], it["title"], "無料・PDFあり" if it.get("pdf") and (b.ROOT / it["pdf"]).exists() else "無料", it.get("card") or it.get("lead", "")) for it in items)


def build_free_all(b, scripts):
    items = free_reports(b)
    for it in items:
        build_free(b, scripts, it)
    if not items:
        return
    path = FREE_LIST + "index.html"; r = b.rel(path)
    body = b.pagehead("無料レポート", "衛星と宇宙のビジネスを、比較表と出典つきでまとめています。新しいものを順に足していきます。登録なしで読めて、PDFは社内での共有や印刷にもお使いいただけます。", ((r, "トップ"), (f"{r}reports/", "業界・市場レポート")), "Free reports") + f"""
<div class="wrap" style="padding-top:30px;padding-bottom:60px"><div class="lt-cards">{free_cards(b, r, items)}</div>
<p class="lt-note">業界ごとの詳しいレポートは<a href="{r}reports/">業界・市場レポート</a>へ。</p></div>"""
    b.pub_page(path, "無料レポート　衛星と宇宙のビジネスを出典つきで", "衛星と宇宙のビジネスを、比較表と出典つきでまとめた無料レポート。登録なしで読めて、PDFをダウンロードできます。", body, "reports/", page="reports", scripts=scripts)


def build(b):
    reps, wl = load(b.ROOT)
    esc, rel, pub_page, pagehead = b.esc, b.rel, b.pub_page, b.pagehead
    scripts = ("assets/store.js", "assets/sync.js", "assets/reports.js")

    # 業界・市場レポートのトップ（2026-12-14 佐藤さんの決定。上は「私たちについて」と同じ帯）
    # 一言 → 市場レポートの一部公開 → 業界マップ（一部モザイク）→ 4分野のタブで業界別レポート → AI に聞く → 無料の要約版 → 見放題のボタン → 法人
    path = "reports/index.html"; r = rel(path)
    items = reps.get("items", [])
    has_sm = lambda it: (b.ROOT / "data" / "reports" / f"{it['id']}-summary.html").exists()
    ready = [it for it in items if it.get("ready")]
    inds = json.loads((b.ROOT / "data" / "industries.json").read_text(encoding="utf-8"))["items"]
    mmap = json.loads((b.ROOT / "data" / "market-map.json").read_text(encoding="utf-8"))["groups"]
    byid = {it["id"]: it for it in items}

    # 1. 市場レポートの一部公開（公開中のいちばん新しいレポート。無料の要約版の最初の見出しまでを、このページで読める）
    feat = ""
    fx = next((it for it in ready if has_sm(it)), None)
    if fx:
        sm = (b.ROOT / "data" / "reports" / f"{fx['id']}-summary.html").read_text(encoding="utf-8")
        hs = [m.start() for m in re.finditer(r"<h2", sm)]
        part = sm[:hs[1]] if len(hs) > 1 else sm[:4000]
        tz = json.loads((b.ROOT / "data" / "reports" / f"{fx['id']}-teaser.json").read_text(encoding="utf-8")) if (b.ROOT / "data" / "reports" / f"{fx['id']}-teaser.json").exists() else {}
        pages = tz.get("pages", 50)
        pts = "".join(f"<li>{esc(x)}</li>" for x in tz.get("points", []))
        feat = f"""<div class="mr">
<div class="mr-head"><span class="lt-st">公開中・約{pages}ページ</span><h3>{esc(fx['title'])}</h3><p>{esc(fx.get('lead', ''))}</p></div>
<div class="mr-body"><div class="mr-read prose">{part}</div>
<div class="mr-lock"><p><b>ここから先は会員の方へ</b>全文（約{pages}ページ）は、会員プランで読めます。</p></div></div>
{f'<div class="mr-pts"><p>全文に入っているもの</p><ul>{pts}</ul></div>' if pts else ''}
<p class="mr-acts"><a class="btn line" href="{r}reports/read/?id={esc(fx['id'])}&amp;sample=1">無料で読める範囲を、続けて読む</a><a class="btn line" href="{r}reports/read/?id={esc(fx['id'])}">全文を読む（会員の方）</a></p>
</div>
<p class="lt-note">ほかに、記事の形の<a href="{r}articles/reports/">市場レポート</a>（前半を公開）もあります。</p>"""

    # 2. 業界マップ（観測の列だけ見せ、ほかの分野はぼかす）
    def col_eo():
        g = "".join(f'<li><b>{esc(x["name"])}</b><span>{esc("・".join(x.get("show", [])))}</span>{"<i>■■■■ ■■■</i>" if x.get("more") else ""}</li>' for x in mmap)
        return f'<div class="imap-col f-eo"><p class="imap-h"><span class="dd-field f-eo">観測</span></p><ul>{g}</ul></div>'
    def col_hidden(k):
        g = "".join('<li><b>■■■■■</b><span>■■■■・■■■■■・■■■</span></li>' for _ in range(5))
        return (f'<div class="imap-col f-{k} hid"><p class="imap-h"><span class="dd-field f-{k}">{b.FIELD_NAME[k]}</span></p>'
                f'<ul aria-hidden="true">{g}</ul><p class="imap-lock">準備中</p></div>')
    imap = f'<div class="imap">{col_eo()}{"".join(col_hidden(k) for k in ("gnss", "com", "wx"))}</div>'

    # 3. 4分野のタブで業界別レポート
    def ind_card(i):
        it = byid.get(i["id"])
        if it and it.get("ready"):
            return b.lt_card(r, f"reports/{i['id']}/" if has_sm(it) else f"reports/read/?id={i['id']}", i["name"], "レポート公開中", it.get("lead", ""))
        return (f'<div class="lt-card soon"><span class="lt-st">{"制作中" if it else "準備中"}</span><b>{esc(i["name"])}</b>'
                f'<a class="lt-wait" href="{r}articles/industry/{i["id"]}/">無料の活用事例を見る →</a>'
                f'<a class="lt-wait" href="{r}waitlist/?p=report-{esc(i["id"])}">レポートができたら知らせてもらう →</a></div>')
    inds_sorted = sorted(inds, key=lambda i: 0 if (byid.get(i["id"]) or {}).get("ready") else 1)
    panels = [("eo", f'<p class="fp-lead">{b.FIELD_LEAD["eo"]}</p><div class="lt-cards">{"".join(ind_card(i) for i in inds_sorted)}</div>')]
    wid = {"gnss": "report-gnss", "com": "report-satcom", "wx": "report-weather"}
    for k in ("gnss", "com", "wx"):
        chips = "".join(f'<span class="ichip">{esc(x)}</span>' for x in b.REPORT_FIELD_INDUSTRIES[k].split("・"))
        panels.append((k, f'<p class="fp-lead">{b.FIELD_LEAD[k]}</p><div class="lt-card soon"><span class="lt-st">準備中</span><b>{b.FIELD_NAME[k]}の業界別レポート</b>'
                          f'<p class="ichips">{chips}</p><a class="lt-wait" href="{r}waitlist/?p={wid[k]}">できたら知らせてもらう →</a></div>'))
    tabs, tjs = b.field_tabs(panels, "分野")

    sms = free_cards(b, r, free_reports(b)) + \
        "".join(b.lt_card(r, f"reports/{it['id']}/", it["title"], "無料", "各業界の要点を8ページほどにまとめた要約版です。") for it in items if has_sm(it))
    body = b.ab_hero(r, "Reports", "衛星ビジネスの今を、<br>業界ごとに読む。",
                     "観測・測位・通信・気象。業界ごとに、衛星データの使い道と市場を、公開情報から出典つきでまとめています。特定の事業者をすすめることはしません。",
                     f'<p class="lt-price">月額<b>{b.PLAN_PRICE:,}</b>円で<em>レポートも読み放題</em></p>', team=True) + f"""
<section class="ab-sec" id="market"><div class="wrap"><p class="eyebrow">Market report</p><h2>市場レポート（一部を無料で公開）</h2>
<p class="ab-sub">最初の章と主な図までは、登録なしでこのページで読めます。続きは会員になると全文を読めます。</p>
{feat or f'<p>最初の業界のレポートを制作中です。<a href="{r}waitlist/?p=report">できたら知らせてもらう</a></p>'}</div></section>
<section class="ab-sec alt" id="map"><div class="wrap"><p class="eyebrow">Industry map</p><h2>業界マップ（一部）</h2>
<p class="ab-sub">衛星ビジネスの事業者を、分野と種類ごとに並べた地図です。いまは観測の一部を見せています。各社の公開情報から（2026年12月時点）、順位ではありません。</p>
{imap}
<p class="lt-note">観測の残りの事業者は、業界ごとのレポートに全部載せています。測位・通信・気象の地図は準備中です。</p></div></section>
<section class="ab-sec" id="fields"><div class="wrap"><p class="eyebrow">By industry</p><h2>業界別レポート</h2>
<p class="ab-sub">分野を押すと切り替わります。レポートのない業界も、無料の活用事例を読めます。</p>
{tabs}
{b.ai_buy(r, "講座とレポートの中身")}</div></section>
<section class="ab-sec alt" id="summary"><div class="wrap"><p class="eyebrow">Free</p><h2>無料で読めるレポート</h2>
<div class="lt-cards">{sms}</div></div></section>
{b.plan_cta(r, f"月額{b.PLAN_PRICE:,}円で全レポートを読み放題にする")}
<section class="ab-sec" id="plans"><div class="wrap narrow0"><h2 style="font-size:22px">料金と、法人の方へ</h2>
<div class="prose"><table><thead><tr><th>版</th><th>料金（税込）</th><th>中身</th></tr></thead><tbody>
<tr><td>無料の要約版</td><td>無料</td><td>各業界の要点（8ページほど）</td></tr>
<tr><td>個人で読む</td><td><a href="{r}my/plan/">会員プラン</a>（月額1,480円）に含む</td><td>公開中のレポートをすべて読めます。全講座・PDF版・サットAIも見放題で、いつでも解約できます</td></tr>
<tr><td>法人版（社内公開可）</td><td>お見積もり</td><td>社内で共有してよい版です。<a href="{r}business/?plan=explain&amp;item=report_corp#quote">お見積もりの依頼</a>から</td></tr>
</tbody></table>
<p style="font-size:13px;color:var(--muted)">会社の経費で申し込む方へ。見積書・請求書・領収書の発行が可能です（<a href="{r}contact/?kind=paperwork">お問い合わせ</a>から）。法人版は請求書払いもできます。前に個人版（月額・1業界の買い切り）を申し込んだ方は、今までどおり読めます。</p>
<p id="rp-msg" role="status" style="font-size:13px"></p></div></div></section>
{tjs}"""
    pub_page(path, "業界・市場レポート　衛星データの業界別レポートと業界マップ", "観測・測位・通信・気象の4分野で、業界ごとに衛星データの使い道と市場を出典つきでまとめたレポート。市場レポートの一部と業界マップは無料。会員プラン（月額1,480円）で全文、法人版はお見積もり。", body, "reports/", page="reports", scripts=scripts)

    build_free_all(b, scripts)

    # 無料の要約版
    for it in reps.get("items", []):
        f = b.ROOT / "data" / "reports" / f"{it['id']}-summary.html"
        if not f.exists():
            continue
        path = f"reports/{it['id']}/index.html"; r = rel(path)
        body = pagehead(f"{it['title']}（無料の要約版）", it.get("lead", ""), ((r, "トップ"), (f"{r}reports/", "業界・市場レポート")), "Report") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px"><p style="margin:0 0 18px"><a class="btn line" href="{r}reports/read/?id={esc(it['id'])}&amp;sample=1">見出しごとに区切った、読みやすい画面で読む</a></p><article class="prose">{f.read_text(encoding="utf-8")}</article>
{free_box(r, it)}<section class="panel" style="margin-top:24px"><p style="margin:0 0 10px">全文（市況の一覧、価格の目安、導入の進め方、出典の一覧）は会員プラン（月額1,480円）で読めます。社内で共有したいときは法人版をどうぞ。</p>
<p class="row" style="gap:8px;flex-wrap:wrap;margin:0"><a class="btn gold" href="{r}reports/">会員プラン・法人版を見る</a><a class="btn line" href="{r}feedback/?from=report-{esc(it['id'])}">このレポートへのご意見</a></p></section></div>"""
        pub_page(path, f"{it['title']}（無料の要約版）", it.get("lead", ""), body, "reports/", page="reports", scripts=scripts)
        b.write(f"reports/{it['id']}/body.html", f.read_text(encoding="utf-8"))   # 読む画面（reports/read/?sample=1）で使う

    # 本文を読む（2026-12-10 から、検定対策講座と同じ学習画面の形。本文を見出し（h2）ごとのステップに分ける。assets/report-read.js）
    # 白の背景で出し、連続学習日数は出さない。?sample=1 なら、無料の要約版（reports/<id>/body.html）を同じ画面で読む
    import json as _json
    meta = {it["id"]: {"title": it["title"], "ind": it.get("industry", "").replace("（", "・").replace("）", ""), "summary": (b.ROOT / "data" / "reports" / f"{it['id']}-summary.html").exists(), "free": (it.get("free") or {}).get("who") if it.get("ready") else None} for it in reps.get("items", [])}
    b.write("reports/read/reports.js", "// 自動で作る（scripts/reports.py）\nwindow.REPORTS = " + _json.dumps(meta, ensure_ascii=False) + ";\n")
    b.learn_shell("reports/read/index.html", "レポートを読む", "report", "reports/read/reports.js",
                  tail=["assets/report-read.js"], streak=False, theme="light")

    # 予約・待機リスト
    items = {w["id"]: w for w in wl.get("items", [])}
    path = "waitlist/index.html"; r = rel(path)
    body = pagehead("予約・お知らせの登録", "準備中の商品ができたときや、お待ちの知らせが出たときに、1回だけお知らせします。", ((r, "トップ"),), "Waitlist") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px">
<section class="panel" id="wl-box"><h3 id="wl-title" style="margin:0 0 6px">読み込んでいます…</h3><p id="wl-lead" style="margin:0 0 12px;color:var(--muted)"></p>
<div class="field"><span>メールアドレス</span><input id="wl-mail" type="email" maxlength="200" autocomplete="email" style="width:100%"></div>
<div class="field" style="margin-top:12px"><span>ほしい中身・使いたい場面（任意）</span><textarea id="wl-note" maxlength="400" style="width:100%;min-height:80px"></textarea></div>
<p style="margin:12px 0 0"><button class="btn gold" id="wl-send" type="button">登録する</button></p>
<p id="wl-msg" role="status" style="font-size:13px;margin:10px 0 0"></p>
<p id="wl-fine" style="font-size:12px;color:var(--muted);margin:10px 0 0">登録したメールアドレスには、この商品ができたときのお知らせを1回だけ送ります。ほかの用途には使いません（<a href="{r}privacy/">プライバシーポリシー</a>）。</p>
</section></div>
<script>window.WAITLIST = {json.dumps(items, ensure_ascii=False)}; window.INDUSTRY_NAMES = {json.dumps({i["id"]: i["name"] for i in inds}, ensure_ascii=False)};</script>"""
    pub_page(path, "予約・お知らせの登録", "準備中の商品ができたときにお知らせします。", body, extra_head='<meta name="robots" content="noindex">\n', page="waitlist", scripts=("assets/store.js", "assets/reports.js"))


    # その業界で働く人が、名乗って全文を受け取る（2026-12-16 佐藤さんの指示。supabase/reports.sql の report_request）
    free = {it["id"]: {"title": it["title"], **it["free"]} for it in reps.get("items", []) if it.get("free") and it.get("ready")}
    if free:
        path = "reports/request/index.html"; r = rel(path)
        body = pagehead("業界の方へ　レポートの全文を受け取る", "その業界で働く方は、無料の登録と会社名で、業界別レポートの全文を読み、PDFで保存できます。", ((r, "トップ"), (f"{r}reports/", "業界・市場レポート")), "Report") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px">
<section class="panel" id="rq-box"><h3 id="rq-title" style="margin:0 0 6px">読み込んでいます…</h3><p id="rq-who" style="margin:0 0 12px;color:var(--muted)"></p>
<div id="rq-form" hidden>
<div class="field"><span>会社名・団体名（必須）</span><input id="rq-company" type="text" maxlength="120" autocomplete="organization" style="width:100%"></div>
<div class="field" style="margin-top:12px"><span>部署（任意）</span><input id="rq-dept" type="text" maxlength="120" style="width:100%"></div>
<p style="margin:12px 0 0;font-size:14px"><label><input id="rq-agree" type="checkbox"> <span id="rq-check"></span></label></p>
<p style="margin:12px 0 0"><button class="btn gold" id="rq-send" type="button">全文を受け取る</button></p>
</div>
<p id="rq-msg" role="status" style="font-size:13px;margin:10px 0 0"></p>
<p style="font-size:12px;color:var(--muted);margin:10px 0 0">会社名と部署は、この業界の方への提供かを確かめることと、レポートの改善にだけ使います。社内で広く共有するときは<a href="{r}business/#quote">法人版</a>をご利用ください（<a href="{r}privacy/">プライバシーポリシー</a>）。</p>
</section></div>
<script>window.REPORT_FREE = {json.dumps(free, ensure_ascii=False)};</script>"""
        pub_page(path, "業界の方へ　レポートの全文を受け取る", "その業界で働く方は、無料の登録と会社名で、業界別レポートの全文を受け取れます。", body, "reports/", extra_head='<meta name="robots" content="noindex">\n', page="report-request", scripts=scripts)

    # PDF 版の販売（受け渡しは supabase/shop.sql と非公開のリポジトリの ops/shop/）
    path = "shop/pdf/index.html"; r = rel(path)
    body = pagehead("PDF版　衛星データビジネスの基礎", "サテライトデータビジネス検定 対策講座の全11章と模擬試験を、1冊のPDFに。", ((r, "トップ"),), "PDF") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px"><div class="prose">
<p>この講座の全11章の本文・図・練習問題と、模擬試験・用語集を1冊にまとめたPDFです（約490ページ）。目次と、問題と答えのあいだを押して行き来できます。パソコン・タブレット・スマートフォンで読めます。</p>
<table><tbody>
<tr><th>価格</th><td><a href="{r}my/plan/">会員プラン</a>（月額1,480円・税込）に含みます。単品の販売は終えました（前に買った方は、このページからダウンロードし直せます）</td></tr>
<tr><th>お届け</th><td>会員の方がこのページで受け取りを申し込むと、お名前と注文番号の透かしを各ページに入れたPDFを作り、メールでお送りします（多くの場合1時間以内）。このページからも、いつでもダウンロードし直せます</td></tr>
<tr><th>使える範囲</th><td>受け取った方ご本人が読むためのものです。複製・配布・共有はできません（<a href="{r}terms/#pdf">利用規約 第14条の5</a>）</td></tr>
<tr><th>不具合</th><td>ファイルが開けないなどの不具合は<a href="{r}contact/">お問い合わせ</a>から</td></tr>
</tbody></table>
<p>会員プラン（月額1,480円）では、Web の講座（学習の記録・章末テスト・連続日数・音声など）も全講座見放題です。紙の本と Kindle 版もあります。<a href="{r}book/">本のご案内</a></p>
</div>
<section class="panel" id="pdf-box" style="margin-top:18px"><p style="margin:0">読み込んでいます…</p></section>
<p id="pdf-msg" role="status" style="font-size:13px;margin-top:10px"></p>
</div>"""
    pub_page(path, "PDF版　衛星データビジネスの基礎", "サテライトデータビジネス検定 対策講座の全11章と模擬試験を1冊のPDFに。会員プラン（月額1,480円）に含みます。", body, page="shop-pdf", scripts=scripts)
