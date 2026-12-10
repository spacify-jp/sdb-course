"""独自資格（衛星データマーケッター、衛星データ解析実技）の公開ページを作る。build.py から呼ぶ。

もとのデータは course/certs.json（紹介文、シラバス、試験の予定、無料のサンプル問題）。
社外秘の資料（問題プール、配点、会員向けの模擬試験など）は、非公開の spacify-jp/sdb-course-private の certs/ にだけある。
ここには、公開してよいものだけを置く。
"""
import json


def load(root):
    return json.loads((root / "course" / "certs.json").read_text(encoding="utf-8"))


def menu(data):
    """「学ぶ」のドロップダウンに出す行"""
    return [(f"courses/{c['id']}/", c["course"], "公開中") for c in data["certs"]]


def cards(data, r, esc):
    out = []
    for c in data["certs"]:
        lis = "".join(f"<li>{esc(x)}</li>" for x in c["cardList"])
        name = esc(c["course"]).replace("講座", "<br>講座")
        out.append(f"""<a class="course-card" href="{r}courses/{c['id']}/"><div class="cc-top"><span class="tag gold">公開中</span><small>{esc(c['cert'])}</small><b>{name}</b></div>
<div class="cc-body"><p>{esc(c['card'])}</p><ul>{lis}</ul><div class="cc-foot"><span class="btn small">資格と講座の内容を見る</span></div></div></a>""")
    return "".join(out)


def _subnav(c, r, here):
    items = [("", "資格と講座"), ("syllabus/", "シラバス"), ("sample/", c["sample"]["title"].replace("無料の", "")), ("exam/", "受験の申し込み")]
    return '<nav class="cert-nav" aria-label="この資格の案内">' + "".join(
        f'<a href="{r}courses/{c["id"]}/{u}"{" aria-current=\"page\"" if u == here else ""}>{t}</a>' for u, t in items) + "</nav>"


def _prereg(c, data, r, esc):
    """右の欄：講座の会員プランと、検定の申し込み（2026-12-08 から受付）"""
    fee = {"marketer": "5,300円", "analysis": "9,200円"}[c["id"]]
    price = {"marketer": "月額1,980円・年額19,800円", "analysis": "月額3,980円・年額39,800円"}[c["id"]]
    return f"""<div class="panel prereg" id="prereg"><p class="eyebrow">Apply</p><h2 style="font-size:20px;margin:0 0 6px">講座と検定の申し込み</h2>
<p style="margin:0 0 6px;font-size:14px"><b>{esc(c['course'])}</b><br><span style="color:var(--muted)">会員プラン {price}（税込）。いつでも解約できます</span></p>
<p style="margin:0 0 12px"><a class="btn gold" style="width:100%" href="{r}my/plan/?course={c['id']}">会員プランに申し込む</a></p>
<p style="margin:0 0 6px;font-size:14px"><b>{esc(c['cert'])}</b><br><span style="color:var(--muted)">受験料 {fee}（税込）。お申し込み後の返金はできません。日程は決まりしだいお知らせします</span></p>
<p style="margin:0 0 12px"><a class="btn line" style="width:100%" href="{r}courses/{c['id']}/exam/">受験を申し込む</a></p>
<p style="margin:0;font-size:12.5px;color:var(--muted)">申し込みには、メールアドレスだけのログインが要ります。パスワードは使いません。会社の経費で申し込む方へ：見積書・請求書・領収書の発行が可能です（<a href="{r}contact/?kind=paperwork">お問い合わせ</a>から）。<a href="{data['line']}" target="_blank" rel="noopener">LINE でお知らせを受け取る</a></p></div>"""


def _head(b, c, r, title, lead, here):
    crumbs = ((r, "トップ"), (f"{r}courses/", "学ぶ")) + (((f"{r}courses/{c['id']}/", c["course"]),) if here else ())
    return b.pagehead(title, lead, crumbs, c["eyebrow"]) + f'<div class="wrap" style="padding-top:18px">{_subnav(c, r, here)}</div>'


def _operator(c, data, esc):
    return (f'<p class="cert-op">{esc(c["cert"])}と{esc(c["course"])}は、Satellite to Decision（運営：{esc(data["operator"])}）が作り、運営しています。'
            f'{esc(c["certNote"])}</p>')


def build(b):
    data = load(b.ROOT)
    esc = b.esc
    for c in data["certs"]:
        cid = c["id"]
        # 資格と講座のトップ
        path = f"courses/{cid}/index.html"; r = b.rel(path)
        goals = "".join(f"<li>{esc(x)}</li>" for x in c["goals"])
        who = "".join(f"<li>{esc(x)}</li>" for x in c["who"])
        feats = "".join(f'<div class="panel"><h3 style="font-size:16px;margin:0 0 6px">{esc(t)}</h3><p style="margin:0;font-size:14px;color:var(--muted)">{esc(d)}</p></div>' for t, d in c["features"])
        levels = ""
        if c.get("levels"):
            levels = '<h2 class="cert-h">級の分け方</h2><dl class="kv">' + "".join(f"<dt>{esc(t)}</dt><dd>{esc(d)}</dd>" for t, d in c["levels"]) + "</dl>"
        cur = ""
        if c.get("curriculum"):
            cur = ('<h2 class="cert-h">講座の中身（全12回）</h2><p style="margin:0 0 10px;font-size:14px;color:var(--muted)">各回に、講義資料、Python のノートブック、小テスト10問と演習があります。</p><ol class="cert-cur">'
                   + "".join(f"<li>{esc(t)}</li>" for _, t in c["curriculum"]) + "</ol>")
        exam = "".join(f"<dt>{esc(k)}</dt><dd>{esc(v)}</dd>" for k, v in c["exam"])
        body = _head(b, c, r, c["cert"], esc(c["lead"]), "") + f"""
<div class="wrap" style="padding-top:22px;padding-bottom:60px"><div class="m-cols wide-side"><div>
<p class="cert-tag">{esc(c['tag'])}</p>
<h2 class="cert-h">合格すると、こんなことができます</h2><ul class="cert-list">{goals}</ul>
<h2 class="cert-h">こんな方に</h2><ul class="cert-list">{who}</ul>
<h2 class="cert-h">特長</h2><div class="cert-feats">{feats}</div>
{levels}{cur}
<h2 class="cert-h">試験の形（予定）</h2><dl class="kv">{exam}</dl>
<p style="font-size:13px;color:var(--muted)">{esc(c['examNote'])}</p>
<h2 class="cert-h">まず試してみる</h2>
<h2 class="cert-h">合格したら</h2><p style="margin:0 0 6px">日本語と英語の合格証（PDF に保存できます）と、デジタルバッジを発行します。バッジは LinkedIn や SNS で共有でき、合格証の番号から、だれでも<a href="{r}certificate/">本物かを確かめられます</a>。</p>
<div class="cert-try"><a class="panel" href="{r}courses/{cid}/syllabus/"><b>シラバスを見る</b><span>{esc(c['sylLead'])}</span></a>
<a class="panel" href="{r}courses/{cid}/sample/"><b>{esc(c['sample']['title'])}</b><span>{len(c['sample']['questions'])}問。ログインしなくても解けます。</span></a></div>
{_operator(c, data, esc)}
</div><div><div style="position:sticky;top:84px">{_prereg(c, data, r, esc)}</div></div></div></div>"""
        b.pub_page(path, c["course"], f"{c['cert']}と{c['course']}の紹介。{c['card']}", body, "courses/")

        # シラバス
        path = f"courses/{cid}/syllabus/index.html"; r = b.rel(path)
        rows = []
        for i, big in enumerate(c["syllabus"], 1):
            mids = "".join(f'<h4>{esc(m["title"])}</h4><ol>' + "".join(f"<li>{esc(x)}</li>" for x in m["items"]) + "</ol>" for m in big["mids"])
            rows.append(f'<div class="panel cert-syl"><h3><span class="tag">大分類{i}</span>　{esc(big["title"])}</h3>{mids}</div>')
        body = _head(b, c, r, f"{c['cert']} シラバス", esc(c["sylLead"]), "syllabus/") + f"""
<div class="wrap" style="padding-top:22px;padding-bottom:60px"><div class="m-cols wide-side"><div>
{''.join(rows)}
<p style="font-size:13px;color:var(--muted)">内容は作成時点のものです。技術や市場の変化に合わせて見直します。</p>
{_operator(c, data, esc)}
</div><div><div style="position:sticky;top:84px">{_prereg(c, data, r, esc)}</div></div></div></div>"""
        b.pub_page(path, f"{c['cert']} シラバス", f"{c['cert']}の出題範囲（シラバス）。", body, "courses/")

        # 無料のサンプル
        path = f"courses/{cid}/sample/index.html"; r = b.rel(path)
        s = c["sample"]
        qs = [{"q": q["q"], "c": q["choices"], "a": q["answer"], "e": q["exp"]} for q in s["questions"]]
        blob = json.dumps({"id": cid, "questions": qs}, ensure_ascii=False).replace("</", "<\\/")
        body = _head(b, c, r, s["title"], esc(s["lead"]), "sample/") + f"""
<div class="wrap" style="padding-top:22px;padding-bottom:60px"><div class="m-cols wide-side"><div>
<div id="sample-quiz" class="sample-quiz"><noscript><p>問題を解くには JavaScript を有効にしてください。</p></noscript></div>
<script type="application/json" id="sample-data">{blob}</script>
{_operator(c, data, esc)}
</div><div><div style="position:sticky;top:84px;display:flex;flex-direction:column;gap:12px"><div class="panel sample-score" id="sample-score"></div>{_prereg(c, data, r, esc)}</div></div></div></div>"""
        b.pub_page(path, s["title"] + "｜" + c["cert"], f"{c['cert']}の{s['title']}。{s['lead']}", body, "courses/",
                   scripts=("assets/store.js", "assets/sample.js"))
    return data


def build_member(b):
    """学習ページの、独自資格の講座のホーム（my/marketer/、my/analysis/）。講座のタブから開く"""
    data = load(b.ROOT)
    esc = b.esc
    for c in data["certs"]:
        cid = c["id"]
        path = f"my/{cid}/index.html"; r = b.rel(path)
        s = c["sample"]
        answers = ",".join(str(q["answer"]) for q in s["questions"])
        body = f"""<div class="m-cols"><div>
<section class="panel"><h2>{esc(c['course'])}</h2>
<p style="margin:-4px 0 10px">{esc(c['card'])}</p>
<div id="cert-chapters" data-cert="{cid}"></div></section>
<section class="panel"><h2>{esc(s['title'])}</h2><div id="ch-sample" data-cert="{cid}" data-answers="{answers}"></div>
<p style="margin:12px 0 0"><a class="btn gold" href="{r}courses/{cid}/sample/">問題を解く</a></p></section>
</div><div>
<section class="panel"><h2>この講座について</h2><ul class="cert-list" style="font-size:14px">
<li><a href="{r}courses/{cid}/">{esc(c['cert'])}と講座の紹介</a></li>
<li><a href="{r}courses/{cid}/syllabus/">シラバス</a></li>
<li><a href="{r}my/plan/?course={cid}">会員プラン</a></li></ul></section>
<section class="panel"><h2>{esc(c['cert'])}</h2><p style="margin:-4px 0 12px;font-size:13.5px;color:var(--muted)">受験の申し込みを受け付けています。日程は決まりしだいお知らせします。</p>
<p style="margin:0 0 8px"><a class="btn gold" style="width:100%" href="{r}courses/{cid}/exam/">受験を申し込む</a></p>
<p style="margin:0"><a class="btn line" style="width:100%" href="{r}my/exams/">受験票と合格証を見る</a></p></section>
<section class="panel"><h2>お知らせを受け取る</h2><p style="margin:-4px 0 12px;font-size:13.5px;color:var(--muted)">試験の日程や、新しい章の公開をお知らせします。</p>
<a class="btn line" style="width:100%" href="{data['line']}" target="_blank" rel="noopener">LINE で友だちになる</a></section>
</div></div>"""
        sc = (f"course/certs/{cid}/course.js", "assets/cert.js") if (b.ROOT / "course" / "certs" / cid / "course.js").exists() else ("assets/cert.js",)
        b.member_page(path, "cert", c["course"], body, course=cid, scripts=sc)
    # 検定の申し込みの一覧・受験票・合格証
    b.member_page("my/exams/index.html", "exams", "検定と合格証", '<div id="exams"></div>', scripts=("assets/cert.js",))


RULES = [
    ("申し込みとお支払い", "学習ページにログインし、合格証に載せるお名前（日本語とローマ字）を入れて、受験料をクレジットカードでお支払いいただきます。お支払いが済むと受験番号が付き、受験票が出ます。"),
    ("試験の日程と受け方", "試験の形式・日程・受け方（オンラインの監視の方法など）は、まだ決まっていない部分があり、決まりしだいメールと学習ページでお知らせします。日程が決まる前でも、お申し込みのあとの返金はできません（下の「取り消しと返金」）。"),
    ("取り消しと返金", "<b>お申し込み（お支払い）のあとの取り消し・返金はできません。</b>ご都合が合わない、受験しなかった、などの場合も同じです。ただし、二重に決済された場合と、当社の都合で試験を中止した場合は、受験料を全額返金します（ご希望の方は、返金に代えて次の回に振り替えられます）。"),
    ("受験のとき", "ご本人が、顔写真の付いた本人確認書類を用意して受けてください。代わりの人による受験、試験中に生成AI・チャット・外部のWebサイト・他の人の助けを使うこと、問題を書き写して外に出すことは禁止です。見つかったときは、合否を取り消すことがあります。"),
    ("合否と合格証", "結果は学習ページでお知らせします。合格した方には、日本語と英語の合格証（PDF に保存できます）と、デジタルバッジを発行します。合格証の番号を知っている人は、だれでも確認のページで本物かを確かめられます（お名前・資格の名前・合格日だけを表示します。得点は載せません）。"),
    ("運営", "試験と講座は、Spacify合同会社（Satellite to Decision）が運営します。お名前などの扱いは、プライバシーポリシーのとおりです。"),
]


def build_exam(b):
    """検定の申し込み（courses/<講座>/exam/）と、合格証の確認（certificate/）"""
    data = load(b.ROOT)
    esc = b.esc
    rules = "".join(f"<dt>{esc(t)}</dt><dd>{esc(d)}</dd>" for t, d in RULES)
    for c in data["certs"]:
        cid = c["id"]
        path = f"courses/{cid}/exam/index.html"; r = b.rel(path)
        exam = "".join(f"<dt>{esc(k)}</dt><dd>{esc(v)}</dd>" for k, v in c["exam"])
        body = _head(b, c, r, f"{c['cert']} 受験の申し込み", esc(c["examNote"]), "exam/") + f"""
<div class="wrap" style="padding-top:22px;padding-bottom:60px"><div class="m-cols wide-side"><div>
<section class="panel"><h2>受験を申し込む</h2><div id="exam-apply" data-cert="{cid}"><noscript><p>申し込みには JavaScript を有効にしてください。</p></noscript></div></section>
<h2 class="cert-h">試験の形（予定）</h2><dl class="kv">{exam}</dl>
<h2 class="cert-h" id="rules">受験の決まり</h2><dl class="kv">{rules}</dl>
<p style="font-size:13px;color:var(--muted)">申し込みのあとの受験票と合格証は、学習ページの「<a href="{r}my/exams/">検定と合格証</a>」で見られます。</p>
{_operator(c, data, esc)}
</div><div><div style="position:sticky;top:84px">{_prereg(c, data, r, esc)}</div></div></div></div>"""
        b.pub_page(path, f"{c['cert']} 受験の申し込み", f"{c['cert']}の受験の申し込み。受験料はクレジットカードで一回払い。", body, "courses/",
                   page="examapply", scripts=("assets/store.js", "assets/sync.js", "assets/cert.js"))
    # 合格証の確認と表示
    path = "certificate/index.html"; r = b.rel(path)
    body = b.pagehead("合格証の確認", "Spacify合同会社が発行した、衛星データマーケッター検定〔仮〕と衛星データ解析実技検定の合格証を確かめられます。",
                      ((r, "トップ"),), "Certificate") + """
<div class="wrap" style="padding-top:22px;padding-bottom:60px"><div id="certificate"><noscript><p>確認には JavaScript を有効にしてください。</p></noscript></div></div>"""
    b.pub_page(path, "合格証の確認", "合格証の番号から、Spacify合同会社が発行した合格証かを確かめるページ。", body, "",
               page="certificate", scripts=("assets/store.js", "assets/sync.js", "assets/cert.js"))


def build_learn(b):
    """独自資格の講座の学習画面（learn/marketer/、learn/analysis/）。画面の仕組みは検定対策講座と同じ（learn/engine.js）"""
    data = load(b.ROOT)
    for c in data["certs"]:
        cid = c["id"]
        if not (b.ROOT / "course" / "certs" / cid / "course.js").exists():
            continue
        path = f"learn/{cid}/index.html"; r = b.rel(path)
        b.write(path, f"""<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{b.esc(c['course'])}｜{b.SITE_NAME}</title>
<meta name="robots" content="noindex">
<link rel="icon" href="{r}assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../app.css">
</head>
<body data-root="{r}" data-course="{cid}">
<header class="bar">
  <div class="bar-in">
    <button class="tocbtn" id="tocbtn" type="button" aria-controls="nav" aria-expanded="false" hidden><span class="burger" aria-hidden="true"></span>目次</button>
    <div class="crumb" id="crumb"></div>
    <div class="streak" id="streak" aria-label="連続学習日数"></div>
    <a class="acct" href="{r}login/" data-acct>ログイン</a>
  </div>
  <div class="prog" id="prog" aria-label="進み具合" hidden>
    <ol class="segs" id="segs"></ol>
    <div class="pmeta"><span class="pct" id="pct">0%</span><span id="left"></span></div>
    <div class="fill" id="fill" hidden></div>
  </div>
</header>
<div class="scrim" id="scrim" hidden></div>
<div class="wrap">
  <nav class="steps" id="nav" aria-label="ステップ"></nav>
  <main><div class="card" id="view"></div></main>
</div>
<footer class="foot" id="foot"></footer>
<script src="{r}assets/store.js"></script>
<script src="{r}assets/sync.js"></script>
<script src="{r}course/certs/{cid}/course.js"></script>
<script src="../focus.js"></script>
<script src="../engine.js"></script>
</body>
</html>
""")
