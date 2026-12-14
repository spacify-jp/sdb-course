"""業界別 衛星データ利活用レポートと、予約・待機リストのページ（build.py から呼ぶ）。

- reports/            レポートの一覧と料金（個人版：月額2,400円か1業界の買い切り40,000円。法人版は見積り）
- reports/<id>/       無料の要約版（data/reports/<id>-summary.html があるときだけ）
- reports/read/?id=   本文を読む（月額の会員か、そのレポートを買った人。本文は Supabase の course_files にだけある）
- shop/pdf/           検定対策講座の本の PDF 版（1,980円の買い切り。ログインして申し込み、透かし入りの PDF をメールとこのページで受け取る）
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


def build(b):
    reps, wl = load(b.ROOT)
    esc, rel, pub_page, pagehead = b.esc, b.rel, b.pub_page, b.pagehead
    scripts = ("assets/store.js", "assets/sync.js", "assets/reports.js")

    # 一覧
    path = "reports/index.html"; r = rel(path)
    rows = []
    for it in reps.get("items", []):
        sm = (b.ROOT / "data" / "reports" / f"{it['id']}-summary.html").exists()
        acts = []
        if sm:
            acts.append(f'<a class="btn line" href="{r}reports/{esc(it["id"])}/">無料の要約版を読む</a>')
        else:
            acts.append(f'<a class="btn line" href="{r}waitlist/?p=report-{esc(it["id"])}">要約版ができたら知らせてもらう</a>')
        if it.get("ready"):
            acts.append(f'<button class="btn gold" type="button" data-buy="{esc(it["id"])}">この業界を買い切り（{it.get("price", 40000):,}円）</button>')
            acts.append(f'<a class="btn line" href="{r}reports/read/?id={esc(it["id"])}">本文を読む（購入済み・会員の方）</a>')
        rows.append(f'<section class="panel" id="r-{esc(it["id"])}" style="margin-top:14px"><h3 style="margin:0 0 6px">{esc(it["title"])}</h3>'
                    f'<p style="margin:0 0 10px;color:var(--muted)">{esc(it.get("lead", ""))}{"" if it.get("ready") else "（制作中）"}</p>'
                    f'<p class="row" style="gap:8px;flex-wrap:wrap;margin:0">{"".join(acts)}</p></section>')
    any_ready = any(it.get("ready") for it in reps.get("items", []))
    # 一覧が「保険・インフラ・農業・自治体など」と書くのに、読めるのは1業界だけで、ほかの業界の人は
    # 月額で何が読めるか・自分の業界はいつかが分からなかった（2026-12-15 成長の打ち手）。
    # 読める業界を料金の表に書き、まだの業界は業界のページと予約（waitlist の report-<id>）への並びにする
    ready_names = [it.get("industry") or it["title"] for it in reps.get("items", []) if it.get("ready")]
    now_txt = f"（いま読めるのは{len(ready_names)}業界：{'、'.join(esc(n) for n in ready_names)}）" if ready_names else ""
    try:
        inds = json.loads((b.ROOT / "data" / "industries.json").read_text(encoding="utf-8")).get("items", [])
    except (OSError, ValueError):
        inds = []
    have = {it["id"] for it in reps.get("items", [])}
    todo = [i for i in inds if i["id"] not in have]
    # できたレポートが業界の一部だけ（例：運輸・物流のうち鉄道）なら、その業界のほかの分野も「準備中」に並べる（点検役の指摘）
    for it in reps.get("items", []):
        m = re.search(r"（(.+?)）", it.get("industry", ""))
        base = next((i for i in inds if i["id"] == it["id"]), None)
        if m and base:
            todo.append({"id": f'{it["id"]}-more', "name": f'{base["name"]}（{m.group(1)}のほかの分野）', "page": it["id"]})
    more_names = {t["id"]: t["name"] for t in todo if "page" in t}
    todo_html = ""
    if todo:
        lis = "".join(f'<li><b>{esc(i["name"])}</b>：<a href="{r}articles/industry/{esc(i.get("page", i["id"]))}/">事例を読む（無料）</a>'
                      f'　<a href="{r}waitlist/?p=report-{esc(i["id"])}">できたら知らせてもらう（予約）</a></li>'
                      for i in todo)
        todo_html = (f'<h2 style="margin-top:28px" id="next">準備中の業界</h2>'
                     f'<p>次の業界のレポートは、まだできていません。業界のページでは、その業界の活用事例を無料で読めます。予約すると、できたときに1回だけお知らせします。</p>'
                     f'<ul class="prose">{lis}</ul>')
    lst = "".join(rows) or f'<p>最初の業界のレポートを制作中です。<a href="{r}waitlist/?p=report">できたら知らせてもらう</a></p>'
    body = pagehead("業界別 衛星データ利活用レポート", "業界ごとに、衛星データの使い道と市況を、出典つきでまとめたレポートです。", ((r, "トップ"),), "Reports") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px"><div class="prose">
<p>保険・インフラ・農業・自治体など、業界ごとに「衛星データで何がわかり、どの判断に使えるか」と、主な事業者・価格の目安・導入の進め方を、公開情報から出典つきで、1業界ずつまとめていきます。特定の事業者をすすめることはしません（<a href="{r}about/#policy">中立性の方針</a>）。</p>
<table id="plans"><thead><tr><th>版</th><th>料金（税込）</th><th>中身</th></tr></thead><tbody>
<tr><td>無料の要約版</td><td>無料</td><td>各業界の要点（8ページほど）</td></tr>
<tr><td>個人版（月額）</td><td>月額2,400円</td><td>公開中のレポートをすべて読めます{now_txt}。自動で更新され、いつでも解約できます</td></tr>
<tr><td>個人版（買い切り）</td><td>1業界 40,000円</td><td>その業界のレポートを期限なく読めます</td></tr>
<tr><td>法人版（社内公開可）</td><td>140,000円から・お見積り</td><td>社内で共有してよい版です。<a href="{r}business/#quote">お見積りの依頼</a>から</td></tr>
</tbody></table>
<p style="font-size:13px;color:var(--muted)">会社の経費で申し込む方へ：見積書・請求書・領収書の発行が可能です（<a href="{r}contact/?kind=paperwork">お問い合わせ</a>から）。法人版は請求書払いもできます。</p>
{f'<p class="row" style="gap:8px;flex-wrap:wrap"><button class="btn gold" type="button" data-sub="monthly">個人版を月額2,400円で読む</button></p>' if any_ready else ""}
<p id="rp-msg" role="status" style="font-size:13px"></p>
</div>
<h2 style="margin-top:28px">レポートの一覧</h2>
{lst}
{todo_html}
<p style="font-size:13px;color:var(--muted);margin-top:18px">お申し込みには<a href="{r}login/">ログイン</a>が要ります。お支払いは Stripe の画面で行います。お申し込みにより<a href="{r}terms/">利用規約</a>と<a href="{r}privacy/">プライバシーポリシー</a>に同意したことになります。</p>
</div>"""
    pub_page(path, "業界別 衛星データ利活用レポート", "業界ごとに、衛星データの使い道と市況を出典つきでまとめたレポート。無料の要約版、個人版、法人版。", body, page="reports", scripts=scripts)

    # 無料の要約版
    for it in reps.get("items", []):
        f = b.ROOT / "data" / "reports" / f"{it['id']}-summary.html"
        if not f.exists():
            continue
        path = f"reports/{it['id']}/index.html"; r = rel(path)
        body = pagehead(f"{it['title']}（無料の要約版）", it.get("lead", ""), ((r, "トップ"), (f"{r}reports/", "業界別レポート")), "Report") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px"><p style="margin:0 0 18px"><a class="btn line" href="{r}reports/read/?id={esc(it['id'])}&amp;sample=1">見出しごとに区切った、読みやすい画面で読む</a></p><article class="prose">{f.read_text(encoding="utf-8")}</article>
<section class="panel" style="margin-top:24px"><p style="margin:0 0 10px">全文（市況の一覧、価格の目安、導入の進め方、出典の一覧）は個人版で読めます。社内で共有したいときは法人版をどうぞ。</p>
<p class="row" style="gap:8px;flex-wrap:wrap;margin:0"><a class="btn gold" href="{r}reports/">個人版・法人版を見る</a><a class="btn line" href="{r}feedback/?from=report-{esc(it['id'])}">このレポートへのご意見</a></p></section></div>"""
        pub_page(path, f"{it['title']}（無料の要約版）", it.get("lead", ""), body, page="reports", scripts=scripts)
        b.write(f"reports/{it['id']}/body.html", f.read_text(encoding="utf-8"))   # 読む画面（reports/read/?sample=1）で使う

    # 本文を読む（2026-12-10 から、検定対策講座と同じ学習画面の形。本文を見出し（h2）ごとのステップに分ける。assets/report-read.js）
    # 白の背景で出し、連続学習日数は出さない。?sample=1 なら、無料の要約版（reports/<id>/body.html）を同じ画面で読む
    import json as _json
    meta = {it["id"]: {"title": it["title"], "summary": (b.ROOT / "data" / "reports" / f"{it['id']}-summary.html").exists()} for it in reps.get("items", [])}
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
<script>window.WAITLIST = {json.dumps(items, ensure_ascii=False)}; window.INDUSTRY_NAMES = {json.dumps({**{i["id"]: i["name"] for i in inds}, **more_names}, ensure_ascii=False)};</script>"""
    pub_page(path, "予約・お知らせの登録", "準備中の商品ができたときにお知らせします。", body, extra_head='<meta name="robots" content="noindex">\n', page="waitlist", scripts=("assets/store.js", "assets/reports.js"))


    # PDF 版の販売（受け渡しは supabase/shop.sql と非公開のリポジトリの ops/shop/）
    path = "shop/pdf/index.html"; r = rel(path)
    body = pagehead("PDF版　衛星データビジネスの基礎", "サテライトデータビジネス検定 対策講座の全11章と模擬試験を、1冊のPDFに。", ((r, "トップ"),), "PDF") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px"><div class="prose">
<p>この講座の全11章の本文・図・練習問題と、模擬試験・用語集を1冊にまとめたPDFです（約490ページ）。目次と、問題と答えのあいだを押して行き来できます。パソコン・タブレット・スマートフォンで読めます。</p>
<table><tbody>
<tr><th>価格</th><td>1,980円（税込・買い切り。自動の更新はありません）</td></tr>
<tr><th>お届け</th><td>お支払いのあと、お名前と注文番号の透かしを各ページに入れたPDFを作り、メールでお送りします（多くの場合1時間以内）。このページからも、いつでもダウンロードし直せます</td></tr>
<tr><th>使える範囲</th><td>購入した方ご本人が読むためのものです。複製・配布・共有はできません（<a href="{r}terms/#pdf">利用規約 第14条の5</a>）。社内で共有するときは<a href="{r}business/#services">社内共有ライセンス</a>をご覧ください</td></tr>
<tr><th>見積書・領収書</th><td>会社の経費で申し込む方へ：見積書・請求書・領収書の発行が可能です（<a href="{r}contact/?kind=paperwork">お問い合わせ</a>から）</td></tr>
<tr><th>返品</th><td>デジタルの商品のため、お支払いのあとの返品はお受けしていません。ファイルが開けないなどの不具合は<a href="{r}contact/">お問い合わせ</a>から</td></tr>
</tbody></table>
<p>Web の講座（会員プラン 月額1,480円、買い切り3,800円）なら、学習の記録・章末テスト・連続日数・音声などが使えます。紙の本と Kindle 版もあります。<a href="{r}book/">本のご案内</a></p>
</div>
<section class="panel" id="pdf-box" style="margin-top:18px"><p style="margin:0">読み込んでいます…</p></section>
<p id="pdf-msg" role="status" style="font-size:13px;margin-top:10px"></p>
</div>"""
    pub_page(path, "PDF版　衛星データビジネスの基礎", "サテライトデータビジネス検定 対策講座の全11章と模擬試験を1冊のPDFに。1,980円の買い切り。", body, page="shop-pdf", scripts=scripts)
