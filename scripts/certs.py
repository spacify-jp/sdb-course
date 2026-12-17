"""独自資格（衛星データビジネス活用、衛星データ解析実技）の公開ページを作る。build.py から呼ぶ。

もとのデータは course/certs.json（紹介文、シラバス、試験の予定、無料のサンプル問題）。
社外秘の資料（問題プール、配点、会員向けの模擬試験など）は、非公開の spacify-jp/sdb-course-private の certs/ にだけある。
ここには、公開してよいものだけを置く。
"""
import json

import study_time  # 講座の学習の目安（scripts/study_time.py）


def load(root):
    return json.loads((root / "course" / "certs.json").read_text(encoding="utf-8"))


def status(c):
    """講座の状態の札。会員プランの申し込みを開いていない講座（courseOpen: false）を「公開中」と書かない
    （解析エンジニア講座は第2〜6回が準備中で申し込めないため。成長の打ち手 2026-12-14 21時）"""
    return "公開中" if c.get("courseOpen", True) else c.get("statusLabel", "準備中")


def menu(data):
    """「学ぶ」のドロップダウンに出す行"""
    return [(f"courses/{c['id']}/", c["course"], status(c)) for c in data["certs"]]


def cards(data, r, esc):
    out = []
    for c in data["certs"]:
        lis = "".join(f"<li>{esc(x)}</li>" for x in c["cardList"])
        name = esc(c["course"]).replace("講座", "<br>講座")
        out.append(f"""<a class="course-card" href="{r}courses/{c['id']}/"><div class="cc-top"><span class="tag {"gold" if c.get("courseOpen", True) else "gray"}">{esc(status(c))}</span><small>{esc(c['cert'])}</small><b>{name}</b></div>
<div class="cc-body"><p>{esc(c['card'])}</p><ul>{lis}</ul><div class="cc-foot"><span class="btn small">資格と講座の内容を見る</span></div></div></a>""")
    return "".join(out)


def _subnav(c, r, here):
    items = [("", "資格と講座"), ("syllabus/", "シラバス"), ("sample/", c["sample"]["title"].replace("無料の", "")), ("exam/", "受験の申し込み" if c.get("examOpen", True) else "検定（準備中）")]
    return '<nav class="cert-nav" aria-label="この資格の案内">' + "".join(
        f'<a href="{r}courses/{c["id"]}/{u}"{" aria-current=\"page\"" if u == here else ""}>{t}</a>' for u, t in items) + "</nav>"


def _prereg(c, data, r, esc):
    """右の欄：講座の会員プランと、検定の申し込み（2026-12-08 から受付）"""
    fee = c["examFee"]   # course/certs.json（ビジネス活用は毎週・1,000円。2026-12-13）
    # 2026-12-15 から、講座は月額1,480円の会員プラン（全講座見放題）に含む（佐藤さんの決定）
    price = "月額1,480円・税込。全講座見放題"
    wl = c.get("waitlist") or {}
    if c.get("courseOpen", True):
        course = f"""<p style="margin:0 0 6px;font-size:14px"><b>{esc(c['course'])}</b><br><span style="color:var(--muted)">会員プラン（{price}）に含みます。いつでも解約できます</span></p>
<p style="margin:0 0 12px"><a class="btn gold" style="width:100%" href="{r}my/plan/">会員プランに申し込む</a></p>"""
    else:
        # 中身ができるまでは申し込みを開かない。無料の回と、公開のお知らせ（予約。関門2の数字になる）を出す
        fl = c.get("freeLesson") or ["", ""]
        course = f"""<p style="margin:0 0 6px;font-size:14px"><b>{esc(c['course'])}</b><br><span style="color:var(--muted)">会員プラン（{price}）に含みます。続きの回を準備中で、公開したら追加の料金なしで使えます</span></p>
<p style="margin:0 0 8px"><a class="btn gold" style="width:100%" href="{r}{fl[0]}">{esc(fl[1])}</a></p>
<p style="margin:0 0 12px"><a class="btn line" style="width:100%" href="{r}waitlist/?p={wl.get('course', '')}">続きの公開を知らせてもらう</a></p>"""
    if c.get("examOpen", True):
        exam = f"""<p style="margin:0 0 6px;font-size:14px"><b>{esc(c['cert'])}</b><br><span style="color:var(--muted)">受験料 {fee}（税込）。{esc(c["examWhen"])}。お申し込み後の返金はできません</span></p>
<p style="margin:0 0 12px"><a class="btn line" style="width:100%" href="{r}courses/{c['id']}/exam/">受験を申し込む</a></p>"""
    else:
        exam = f"""<p style="margin:0 0 6px;font-size:14px"><b>{esc(c['cert'])}</b><br><span style="color:var(--muted)">準備中です。受験の申し込みは止めています</span></p>
<p style="margin:0 0 12px"><a class="btn line" style="width:100%" href="{r}waitlist/?p={wl.get('exam', '')}">検定ができたら知らせてもらう</a></p>"""
    return f"""<div class="panel prereg" id="prereg"><p class="eyebrow">Apply</p><h2 style="font-size:20px;margin:0 0 6px">講座と検定の申し込み</h2>
{course}
{exam}
<p style="margin:0;font-size:12.5px;color:var(--muted)">申し込みには、メールアドレスだけのログインが要ります。パスワードは使いません。会社の経費で申し込む方へ。見積書・請求書・領収書の発行が可能です（<a href="{r}contact/?kind=paperwork">お問い合わせ</a>から）。<a href="{data['line']}" target="_blank" rel="noopener">LINE でお知らせを受け取る</a></p></div>"""


def _head(b, c, r, title, lead, here):
    crumbs = ((r, "トップ"), (f"{r}courses/", "学ぶ")) + (((f"{r}courses/{c['id']}/", c["course"]),) if here else ())
    return b.pagehead(title, lead, crumbs, c["eyebrow"], team=True) + f'<div class="wrap" style="padding-top:18px">{_subnav(c, r, here)}</div>'


def _operator(c, data, esc):
    return (f'<p class="cert-op">{esc(c["cert"])}と{esc(c["course"])}は、Satellite to Decision（{esc(data["operator"])}が運営）が作り、運営しています。'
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
            note = c.get("curNote") or "各回に、講義資料、Python のノートブック、小テスト10問と演習があります。"
            cur = (f'<h2 class="cert-h">講座の中身（全{len(c["curriculum"])}回）</h2><p style="margin:0 0 10px;font-size:14px;color:var(--muted)">{esc(note)}</p><ol class="cert-cur">'
                   + "".join(f"<li>{esc(t)}</li>" for _, t in c["curriculum"]) + "</ol>")
        prep = ""
        if c.get("prep"):
            prep = '<h2 class="cert-h">始める前に用意するもの</h2><ul class="cert-list">' + "".join(f"<li>{esc(x)}</li>" for x in c["prep"]) + "</ul>"
        fl = c.get("freeLesson")
        free = f'<a class="panel" href="{r}{fl[0]}"><b>{esc(fl[1])}</b><span>{esc(fl[2])}</span></a>' if fl else ""
        if c.get("examOpen", True):
            passed = f"""<h2 class="cert-h">合格したら</h2><p style="margin:0 0 6px">日本語と英語の合格証（PDF に保存できます）と、デジタルバッジを発行します。バッジは LinkedIn や SNS で共有でき、合格証の番号から、だれでも<a href="{r}certificate/">本物かを確かめられます</a>。</p>
<p style="margin:0 0 6px">合格した方は、名刺や履歴書に<b>「{esc(c['sdTitle'])}」</b>と書けます。「SD認定」は Satellite to Decision（Spacify合同会社が運営）独自の認定で、サテライトデータビジネス検定とは別のものです。</p>"""
        else:
            passed = ""
        exam = "".join(f"<dt>{esc(k)}</dt><dd>{esc(v)}</dd>" for k, v in c["exam"])
        pace = study_time.certs_course(cid) if c.get("courseOpen", True) else None
        body = _head(b, c, r, c["cert"], esc(c["lead"]), "") + f"""
<div class="wrap" style="padding-top:22px;padding-bottom:60px"><div class="m-cols wide-side"><div>
<p class="cert-tag">{esc(c['tag'])}</p>
{study_time.panel(pace, esc) if pace else ""}
<h2 class="cert-h">{"合格すると" if c.get("examOpen", True) else "学ぶと"}、こんなことができます</h2><ul class="cert-list">{goals}</ul>
<h2 class="cert-h">こんな方に</h2><ul class="cert-list">{who}</ul>
<h2 class="cert-h">特長</h2><div class="cert-feats">{feats}</div>
{levels}{cur}{prep}
<h2 class="cert-h">{esc(c.get("examHead") or "試験の形（予定）")}</h2><dl class="kv">{exam}</dl>
<p style="font-size:13px;color:var(--muted)">{esc(c['examNote'])}</p>
{passed}
<h2 class="cert-h">まず試してみる</h2>
<div class="cert-try">{free}<a class="panel" href="{r}courses/{cid}/syllabus/"><b>シラバスを見る</b><span>{esc(c['sylLead'])}</span></a>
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
        if c.get("examOpen", True):
            exam_box = f'''<p style="margin:-4px 0 12px;font-size:13.5px;color:var(--muted)">受験の申し込みを受け付けています（{esc(c["examWhen"])}）。</p>
<p style="margin:0 0 8px"><a class="btn gold" style="width:100%" href="{r}courses/{cid}/exam/">受験を申し込む</a></p>'''
        else:
            exam_box = f'''<p style="margin:-4px 0 12px;font-size:13.5px;color:var(--muted)">準備中です。受験の申し込みは止めています。</p>
<p style="margin:0 0 8px"><a class="btn gold" style="width:100%" href="{r}waitlist/?p={(c.get("waitlist") or {}).get("exam", "")}">検定ができたら知らせてもらう</a></p>'''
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
<section class="panel"><h2>{esc(c['cert'])}</h2>{exam_box}
<p style="margin:0"><a class="btn line" style="width:100%" href="{r}my/exams/">受験票と合格証を見る</a></p></section>
<section class="panel"><h2>お知らせを受け取る</h2><p style="margin:-4px 0 12px;font-size:13.5px;color:var(--muted)">試験の日程や、新しい章の公開をお知らせします。</p>
<a class="btn line" style="width:100%" href="{data['line']}" target="_blank" rel="noopener">LINE で友だちになる</a></section>
</div></div>"""
        sc = (f"course/certs/{cid}/course.js", "assets/cert.js") if (b.ROOT / "course" / "certs" / cid / "course.js").exists() else ("assets/cert.js",)
        b.member_page(path, "cert", c["course"], body, course=cid, scripts=sc)
    # 検定の申し込みの一覧・受験票・合格証
    b.member_page("my/exams/index.html", "exams", "検定と合格証", '<div id="exams"></div>', scripts=("assets/cert.js",))
    # 本試験の専用ページ（ほかのメニューを出さない。受験コードで入る。ログインは要らない。カメラは使わない。assets/exam-room.js）
    path = "exam/room/index.html"; r = b.rel(path)
    b.write(path, b.head("試験会場（受験コードで入る）", "独自資格の本試験の専用ページ。受験コードで入ります。", r, '<meta name="robots" content="noindex">\n') + f"""<body class="member exam-take" data-page="examtake" data-root="{r}">
<header class="take-head"><div class="in"><b>{b.SITE_NAME}</b><span>検定の試験画面</span></div></header>
<main class="take-main"><div id="take"><p style="color:var(--muted)">読み込んでいます…</p><noscript><p>受験には JavaScript を有効にしてください。</p></noscript></div></main>
<script src="{r}assets/store.js"></script>
<script src="{r}assets/sync.js"></script>
<script src="{r}assets/exam-room.js"></script>
</body></html>
""")
    old = "my/exams/take/index.html"; ro = b.rel(old)
    b.write(old, f'<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>試験会場へ</title><meta http-equiv="refresh" content="0;url={ro}exam/room/"><p><a href="{ro}exam/room/">試験会場へ</a></p>')


RULES = [
    ("申し込みとお支払い", "学習ページにログインし、合格証に載せるお名前（日本語とローマ字）を入れて、受験料をクレジットカードでお支払いいただきます。お支払いが済むと受験番号が付き、受験票が出ます。"),
    ("試験の日程と受け方", "衛星データビジネス活用検定〔仮〕は、いつでも受けられます。お申し込みの日から14日以内なら、平日も土日も好きなときに始められ、始めてから90分で終わります。日程を決めて行う検定は、決めた日時に一斉に、オンラインで受けます。どちらも、全画面にできる端末では全画面で受けます。日程のまだ決まっていない検定は、決まりしだいメールと学習ページでお知らせします。日程が決まる前でも、お申し込みのあとの返金はできません（下の「取り消しと返金」）。"),
    ("取り消しと返金", "<b>お申し込み（お支払い）のあとの取り消し・返金はできません。</b>ご都合が合わない、受験しなかった、などの場合も同じです。ただし、二重に決済された場合と、当社の都合で試験を中止した場合は、受験料を全額返金します（ご希望の方は、返金に代えて次の回に振り替えられます）。"),
    ("受験のとき", "申し込んだご本人が、メールでお送りする受験コード（お一人ずつ・その回だけ。いつでも受けられる検定はお支払いのあとすぐ学習ページの受験の一覧に出て、メールでもお送りします。日程を決めて行う検定は試験の2日前にお送りします）で試験会場のページに入り、ひとりで受けてください。コードをほかの人に教えることは禁止です。不正防止のため、試験のあいだの操作（ほかのタブやアプリへの切り替え、全画面の解除、コピー）と答えた時刻を記録し、画面に受験番号を薄く表示します。前に受けた日から30日のあいだは、次の回に申し込めません。代わりの人による受験、試験中に生成AI・チャット・外部のWebサイト・他の人の助けを使うこと、問題を書き写して外に出すことは禁止です。見つかったときは、合否を取り消すことがあります。"),
    ("合否と合格証", "衛星データビジネス活用検定〔仮〕の合否は、提出のあと自動で判定し、1時間ほどで学習ページでお知らせします（メールでもお送りします）。操作の記録（ほかのタブやアプリへの切り替えなど）が多いとき、または答えのあいだが長く空くことが何度もあったときは、その回は判定せず、無料で1回受け直していただきます。受け直しでも同じときは不合格になります。日程を決めて行う検定の結果も、学習ページでお知らせします。合格した方には、日本語と英語の合格証（PDF に保存できます）と、デジタルバッジを発行します。合格証の番号を知っている人は、だれでも照会のページで本物かを確かめられます。番号だけで分かるのは、有効か・認定の名前・合格日で、お名前と得点は表示しません（会社などが履歴書のお名前を入れると、一致するかだけが分かります）。お名前つきの合格証は、ご本人が共有のリンクを渡した相手だけが見られます。"),
    ("運営", "試験と講座は、Spacify合同会社（Satellite to Decision）が運営します。お名前などの扱いは、プライバシーポリシーのとおりです。"),
]


def build_exam(b):
    """検定の申し込み（courses/<講座>/exam/）と、合格証の確認（certificate/）"""
    data = load(b.ROOT)
    esc = b.esc
    # RULES はこのファイルの中の決まった文（太字の <b> を使う）なので、本文はそのまま出す
    rules = "".join(f"<dt>{esc(t)}</dt><dd>{d}</dd>" for t, d in RULES)
    for c in data["certs"]:
        cid = c["id"]
        path = f"courses/{cid}/exam/index.html"; r = b.rel(path)
        exam = "".join(f"<dt>{esc(k)}</dt><dd>{esc(v)}</dd>" for k, v in c["exam"])
        if c.get("examOpen", True):
            apply = f'''<section class="panel"><h2>受験を申し込む</h2><div id="exam-apply" data-cert="{cid}"><noscript><p>申し込みには JavaScript を有効にしてください。</p></noscript></div></section>'''
        else:
            # 受付を止めている検定（2026-12-13 解析の基礎級。超入門を先に開いた）。待機リストで知らせる
            apply = f'''<section class="panel"><h2>受験の申し込みは止めています</h2><p style="margin:-4px 0 12px">{esc(c["examNote"])}</p>
<a class="btn gold" href="{r}waitlist/?p={(c.get("waitlist") or {}).get("exam", "")}">検定ができたら知らせてもらう</a></section>'''
        # 受けるまでの流れ（2026-12-13 佐藤さんの指示：会員登録 → 申し込み → 受験 をはっきり書く）
        flow = ""
        if c.get("examFlow"):
            flow = '<section class="panel"><h2>受けるまでの流れ</h2><ol style="margin:0;padding-left:1.4em">' + "".join(
                f'<li style="margin:0 0 8px"><b>{esc(t)}</b><br>{esc(d)}</li>' for t, d in c["examFlow"]) + "</ol></section>"
        body = _head(b, c, r, f"{c['cert']} 受験の申し込み", esc(c["examNote"]), "exam/") + f"""
<div class="wrap" style="padding-top:22px;padding-bottom:60px"><div class="m-cols wide-side"><div>
{flow}
{apply}
<h2 class="cert-h">{esc(c.get("examHead") or "試験の形（予定）")}</h2><dl class="kv">{exam}</dl>
<h2 class="cert-h" id="rules">受験の決まり</h2><dl class="kv">{rules}</dl>
<p style="font-size:13px;color:var(--muted)">申し込みのあとの受験票と合格証は、学習ページの「<a href="{r}my/exams/">検定と合格証</a>」で見られます。</p>
{_operator(c, data, esc)}
</div><div><div style="position:sticky;top:84px">{_prereg(c, data, r, esc)}</div></div></div></div>"""
        b.pub_page(path, f"{c['cert']} 受験の申し込み", f"{c['cert']}の受験の申し込み。受験料はクレジットカードで一回払い。", body, "courses/",
                   page="examapply", scripts=("assets/store.js", "assets/sync.js", "assets/cert.js"))
    # 合格証の照会（会社向け）と、本人の合格証・バッジ。出すものの決まりは assets/cert.js の pageCertificate
    path = "certificate/index.html"; r = b.rel(path)
    body = b.pagehead("合格証の照会", "SD認定（衛星データビジネス活用・衛星データ解析実技）の合格証の番号から、Spacify合同会社が発行した有効な合格証かを確かめられます。",
                      ((r, "トップ"),), "Certificate") + """
<div class="wrap" style="padding-top:22px;padding-bottom:60px"><div id="certificate"><noscript><p>照会には JavaScript を有効にしてください。</p></noscript></div></div>"""
    body = body.replace('<div id="certificate">', f'<p style="margin:0 0 14px;font-size:13.5px;color:var(--muted)">{esc(SD_NOTE)}<a href="{r}sd/">SD認定について</a></p><div id="certificate">', 1)
    b.pub_page(path, "合格証の照会", "SD認定の合格証の番号から、Spacify合同会社が発行した有効な合格証かを確かめるページ。お名前と得点は表示しません。", body, "",
               page="certificate", scripts=("assets/store.js", "assets/sync.js", "assets/vendor/qrcode-generator-2.0.4.js", "assets/cert.js"))


def build_learn(b):
    """独自資格の講座の学習画面（learn/marketer/、learn/analysis/）。画面の仕組みは検定対策講座と同じ（learn/engine.js）"""
    data = load(b.ROOT)
    for c in data["certs"]:
        cid = c["id"]
        if not (b.ROOT / "course" / "certs" / cid / "course.js").exists():
            continue
        b.learn_shell(f"learn/{cid}/index.html", c["course"], cid, f"course/certs/{cid}/course.js", base=f"course/certs/{cid}/")



# ---------------------------------------------------------------- SD認定の案内（sd/。2026-12-18 佐藤さんの決定「独自資格に軸足を置く」）
# 検定対策は入口、ゴールは SD認定。検定の受験者にも「合格の先に SD認定」を見せる。
# 書き方の決まり（CLAUDE.md）。SD認定と書くときは、当社独自の認定で、サテライトデータビジネス検定とは別のものだと同じ文脈で添える。
# まだ無い資格（分野ごとの SD認定など）を、受けられるように書かない。
SD_NOTE = "「SD認定」は Satellite to Decision（Spacify合同会社が運営）独自の認定で、サテライトデータビジネス検定とは別のものです。"


def sd_box(r, esc, where=""):
    """講座の紹介・試験情報・模擬試験の結果などに置く「合格の先に、SD認定」の囲み"""
    c = next((x for x in load_cached()["certs"] if x.get("examOpen", True)), None)
    if not c:
        return ""
    q = f"?from={where}" if where else ""
    return f"""<div class="panel sd-next"><p class="eyebrow">Next</p><h3>検定の準備の先に、SD認定</h3>
<p>検定対策で身につけた衛星データの基礎を、仕事で使う判断まで進めたら、名刺や履歴書に「{esc(c['sdTitle'])}」と書けます。いつでも受けられて、受験料は{esc(c['examFee'])}（税込）。講座は会員プランに含みます。</p>
<p class="sd-note">{esc(SD_NOTE)}</p>
<p class="plan-cta-btns"><a class="btn gold" href="{r}sd/{q}">SD認定について見る</a><a class="btn line" href="{r}courses/{c['id']}/sample/{q}">無料の模擬試験を解く</a></p></div>"""


_CACHE = {}


def load_cached():
    if "d" not in _CACHE:
        from pathlib import Path
        _CACHE["d"] = load(Path(__file__).resolve().parent.parent)
    return _CACHE["d"]


def build_sd(b):
    """SD認定の案内ページ（sd/）。今受けられる認定、取ったあとに使えるもの、書き方、会社・団体の方へ"""
    data = load(b.ROOT)
    esc = b.esc
    path = "sd/index.html"; r = b.rel(path)
    rows = []
    for c in data["certs"]:
        if c.get("examOpen", True):
            st = f'<span class="tag gold">受付中</span>'
            act = f'<a class="btn gold small" href="{r}courses/{c["id"]}/exam/">受験を申し込む</a><a class="btn line small" href="{r}courses/{c["id"]}/">講座と資格の内容</a>'
            meta = f'受験料 {esc(c["examFee"])}（税込）。{esc(c["examWhen"])}'
        else:
            st = f'<span class="tag gray">準備中</span>'
            act = f'<a class="btn line small" href="{r}courses/{c["id"]}/">講座の内容</a>'
            meta = "検定は準備中です。受験の申し込みは止めています。"
        rows.append(f"""<div class="panel sd-cert">{st}<h3>{esc(c['sdTitle'])}</h3>
<p class="sd-cert-sub">{esc(c['cert'])}（{esc(c['course'])}）</p><p>{esc(c['card'])}</p><p class="sd-cert-meta">{meta}</p><p class="plan-cta-btns">{act}</p></div>""")
    open_c = next((c for c in data["certs"] if c.get("examOpen", True)), data["certs"][0])
    body = b.pagehead("SD認定", "学んだことを、名刺や履歴書に書ける形に。" + esc(SD_NOTE), ((r, "トップ"), (f"{r}courses/", "学ぶ")), "SD Certification", team=True) + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px"><div class="prose">
<h2>SD認定とは</h2>
<p>SD認定は、衛星データを使う側の判断と知識を、当社が出題し、合格した人に合格証を発行する認定です。SD は Satellite to Decision（衛星から、判断へ）の頭文字です。</p>
<p>合格証の番号から、だれでも本物かを確かめられます。会社の人事や取引先が、履歴書や名刺に書かれた SD認定を、その場で照会できます。</p>
<h2>検定の準備と、SD認定の関係</h2>
<p>サテライトデータビジネス検定は、衛星データビジネスの基礎を広く問う外部の検定です。SD認定は、その基礎の上で、仕事で衛星データを選ぶ・買う・社内に説明する判断を問います。検定の準備で学んだことは、そのまま SD認定の前提になります。</p>
<p>どちらか一方だけを受けることもできます。検定の日程と範囲は、検定の公式サイトでご確認ください。</p>
</div>
<h2 class="cert-h" id="list">SD認定の一覧</h2>
<div class="sd-certs">{''.join(rows)}</div>
<div class="prose">
<h2 id="use">合格したら、使えるもの</h2>
<ul><li><b>日本語と英語の合格証</b>（PDF に保存できます）</li>
<li><b>照会のページ</b>。合格証の番号だけで、有効か・認定の名前・合格日が分かります。お名前と得点は出しません。会社が履歴書のお名前を入れると、一致するかだけが分かります（<a href="{r}certificate/">照会のページ</a>）</li>
<li><b>バッジ</b>。SNS 向けの丸いバッジと、名刺やメールの署名向けの横長のバッジ（照会の QR つき）</li>
<li><b>LinkedIn への追加</b>。合格証のページのボタンから、資格の欄に追加できます</li></ul>
<h2 id="write">名刺や履歴書への書き方</h2>
<p>履歴書の資格欄には、合格した年月と認定の名前を略さずに書き、当社独自の認定であることを添えます。</p>
<ul><li>履歴書の例　「20XX年X月　{esc(open_c['sdTitle'])} 合格（Satellite to Decision 独自の認定）」</li>
<li>名刺の例　「{esc(open_c['sdTitle'])}」と、照会の QR つきの横長のバッジ</li></ul>
<p>名刺に資格を載せてよいかは、会社の決まりを確かめてください。</p>
<h2 id="business">会社・団体の方へ</h2>
<p>社内研修の修了の条件として、SD認定を使えます。受講者の講座の進み具合と、SD認定の合否と合格証の番号は、法人ライセンスの担当者の画面で確かめられます。受験料は1人{esc(open_c['examFee'])}で、講座と研修の費用は個別にお見積もりします。</p>
<p><a href="{r}business/">法人の方へ</a>　<a href="{r}contact/?kind=business">お問い合わせ</a></p>
</div>
<p class="sd-note">{esc(SD_NOTE)}出題と合格証の発行は Spacify合同会社が行います。</p>
</div>"""
    b.pub_page(path, "SD認定（Satellite to Decision 独自の認定）",
               "SD認定は、衛星データを使う側の判断と知識を問う Satellite to Decision 独自の認定です。いま受けられる認定、合格証と照会、名刺や履歴書への書き方、研修での使い方。サテライトデータビジネス検定とは別のものです。",
               body, "courses/")
