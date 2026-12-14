"""業界別 衛星データ利活用レポートと、予約・待機リストのページ（build.py から呼ぶ）。

- reports/            レポートの一覧（個人は会員プラン 月額1,480円に含む〔2026-12-15〕。法人版は見積り）
- reports/<id>/       無料の要約版（data/reports/<id>-summary.html があるときだけ）
- reports/read/?id=   本文を読む（会員か、前にそのレポートを買った人。本文は Supabase の course_files にだけある）
- shop/pdf/           検定対策講座の本の PDF 版（会員プランに含む〔2026-12-15〕。会員がこのページで受け取り、透かし入りの PDF をメールとこのページで受け取る）
- waitlist/?p=<id>    予約・待機リスト（開発線の「10〜30人で検証」。data/waitlist.json の商品だけ受け付ける）
中身の一覧は data/reports.json と data/waitlist.json。レポートの本文はこのリポジトリに置かない。
"""
import json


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
            acts.append(f'<a class="btn gold" href="{r}reports/read/?id={esc(it["id"])}">本文を読む（会員の方）</a>')
        rows.append(f'<section class="panel" id="r-{esc(it["id"])}" style="margin-top:14px"><h3 style="margin:0 0 6px">{esc(it["title"])}</h3>'
                    f'<p style="margin:0 0 10px;color:var(--muted)">{esc(it.get("lead", ""))}{"" if it.get("ready") else "（制作中）"}</p>'
                    f'<p class="row" style="gap:8px;flex-wrap:wrap;margin:0">{"".join(acts)}</p></section>')
    any_ready = any(it.get("ready") for it in reps.get("items", []))
    lst = "".join(rows) or f'<p>最初の業界のレポートを制作中です。<a href="{r}waitlist/?p=report">できたら知らせてもらう</a></p>'
    body = pagehead("業界別 衛星データ利活用レポート", "業界ごとに、衛星データの使い道と市況を、出典つきでまとめたレポートです。", ((r, "トップ"),), "Reports") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px"><div class="prose">
<p>保険・インフラ・農業・自治体など、業界ごとに「衛星データで何がわかり、どの判断に使えるか」と、主な事業者・価格の目安・導入の進め方を、公開情報から出典つきでまとめます。特定の事業者をすすめることはしません（<a href="{r}about/#policy">中立性の方針</a>）。</p>
<table id="plans"><thead><tr><th>版</th><th>料金（税込）</th><th>中身</th></tr></thead><tbody>
<tr><td>無料の要約版</td><td>無料</td><td>各業界の要点（8ページほど）</td></tr>
<tr><td>個人で読む</td><td><a href="{r}my/plan/">会員プラン</a>（月額1,480円）に含む</td><td>公開中のレポートをすべて読めます。会員プランは全講座・PDF版・AI に聞くも見放題で、いつでも解約できます</td></tr>
<tr><td>法人版（社内公開可）</td><td>お見積もり</td><td>社内で共有してよい版です。<a href="{r}business/#quote">お見積もりの依頼</a>から</td></tr>
</tbody></table>
<p style="font-size:13px;color:var(--muted)">会社の経費で申し込む方へ：見積書・請求書・領収書の発行が可能です（<a href="{r}contact/?kind=paperwork">お問い合わせ</a>から）。法人版は請求書払いもできます。</p>
{f'<p class="row" style="gap:8px;flex-wrap:wrap"><a class="btn gold" href="{r}my/plan/">月額1,480円の会員プランで読む</a></p>' if any_ready else ""}
<p id="rp-msg" role="status" style="font-size:13px"></p>
</div>
<h2 style="margin-top:28px">レポートの一覧</h2>
{lst}
<p style="font-size:13px;color:var(--muted);margin-top:18px">前に個人版（月額・1業界の買い切り）を申し込んだ方は、今までどおり読めます。</p>
</div>"""
    pub_page(path, "業界別 衛星データ利活用レポート", "業界ごとに、衛星データの使い道と市況を出典つきでまとめたレポート。無料の要約版、会員プラン（月額1,480円）で全文、法人版。", body, page="reports", scripts=scripts)

    # 無料の要約版
    for it in reps.get("items", []):
        f = b.ROOT / "data" / "reports" / f"{it['id']}-summary.html"
        if not f.exists():
            continue
        path = f"reports/{it['id']}/index.html"; r = rel(path)
        body = pagehead(f"{it['title']}（無料の要約版）", it.get("lead", ""), ((r, "トップ"), (f"{r}reports/", "業界別レポート")), "Report") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px"><p style="margin:0 0 18px"><a class="btn line" href="{r}reports/read/?id={esc(it['id'])}&amp;sample=1">見出しごとに区切った、読みやすい画面で読む</a></p><article class="prose">{f.read_text(encoding="utf-8")}</article>
<section class="panel" style="margin-top:24px"><p style="margin:0 0 10px">全文（市況の一覧、価格の目安、導入の進め方、出典の一覧）は会員プラン（月額1,480円）で読めます。社内で共有したいときは法人版をどうぞ。</p>
<p class="row" style="gap:8px;flex-wrap:wrap;margin:0"><a class="btn gold" href="{r}reports/">会員プラン・法人版を見る</a><a class="btn line" href="{r}feedback/?from=report-{esc(it['id'])}">このレポートへのご意見</a></p></section></div>"""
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
<script>window.WAITLIST = {json.dumps(items, ensure_ascii=False)};</script>"""
    pub_page(path, "予約・お知らせの登録", "準備中の商品ができたときにお知らせします。", body, extra_head='<meta name="robots" content="noindex">\n', page="waitlist", scripts=("assets/store.js", "assets/reports.js"))


    # PDF 版の販売（受け渡しは supabase/shop.sql と非公開のリポジトリの ops/shop/）
    path = "shop/pdf/index.html"; r = rel(path)
    body = pagehead("PDF版　衛星データビジネスの基礎", "サテライトデータビジネス検定 対策講座の全11章と模擬試験を、1冊のPDFに。", ((r, "トップ"),), "PDF") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px"><div class="prose">
<p>この講座の全11章の本文・図・練習問題と、模擬試験・用語集を1冊にまとめたPDFです（約490ページ）。目次と、問題と答えのあいだを押して行き来できます。パソコン・タブレット・スマートフォンで読めます。</p>
<table><tbody>
<tr><th>価格</th><td><a href="{r}my/plan/">会員プラン</a>（月額1,480円・税込）に含みます。単品の販売は終えました（前に買った方は、このページからダウンロードし直せます）</td></tr>
<tr><th>お届け</th><td>会員の方がこのページで受け取りを申し込むと、お名前と注文番号の透かしを各ページに入れたPDFを作り、メールでお送りします（多くの場合1時間以内）。このページからも、いつでもダウンロードし直せます</td></tr>
<tr><th>使える範囲</th><td>受け取った方ご本人が読むためのものです。複製・配布・共有はできません（<a href="{r}terms/#pdf">利用規約 第14条の5</a>）。社内で共有するときは<a href="{r}business/#services">社内共有ライセンス</a>をご覧ください</td></tr>
<tr><th>不具合</th><td>ファイルが開けないなどの不具合は<a href="{r}contact/">お問い合わせ</a>から</td></tr>
</tbody></table>
<p>会員プラン（月額1,480円）では、Web の講座（学習の記録・章末テスト・連続日数・音声など）も全講座見放題です。紙の本と Kindle 版もあります。<a href="{r}book/">本のご案内</a></p>
</div>
<section class="panel" id="pdf-box" style="margin-top:18px"><p style="margin:0">読み込んでいます…</p></section>
<p id="pdf-msg" role="status" style="font-size:13px;margin-top:10px"></p>
</div>"""
    pub_page(path, "PDF版　衛星データビジネスの基礎", "サテライトデータビジネス検定 対策講座の全11章と模擬試験を1冊のPDFに。会員プラン（月額1,480円）に含みます。", body, page="shop-pdf", scripts=scripts)
