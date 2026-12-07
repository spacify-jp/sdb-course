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
    return [(f"courses/{c['id']}/", c["course"], "事前登録受付中") for c in data["certs"]]


def cards(data, r, esc):
    out = []
    for c in data["certs"]:
        lis = "".join(f"<li>{esc(x)}</li>" for x in c["cardList"])
        name = esc(c["course"]).replace("講座", "<br>講座")
        out.append(f"""<a class="course-card" href="{r}courses/{c['id']}/"><div class="cc-top"><span class="soon">準備中</span><small>{esc(c['cert'])}</small><b>{name}</b></div>
<div class="cc-body"><p>{esc(c['card'])}</p><ul>{lis}</ul><div class="cc-foot"><span class="btn small">資格と講座の内容を見る</span></div></div></a>""")
    return "".join(out)


def _subnav(c, r, here):
    items = [("", "資格と講座"), ("syllabus/", "シラバス"), ("sample/", c["sample"]["title"].replace("無料の", ""))]
    return '<nav class="cert-nav" aria-label="この資格の案内">' + "".join(
        f'<a href="{r}courses/{c["id"]}/{u}"{" aria-current=\"page\"" if u == here else ""}>{t}</a>' for u, t in items) + "</nav>"


def _prereg(c, data, r, esc):
    nxt = f"courses%2F{c['id']}%2F"
    return f"""<div class="panel prereg" id="prereg"><p class="eyebrow">Pre-registration</p><h2 style="font-size:20px;margin:0 0 6px">事前登録</h2>
<p style="margin:0 0 14px;font-size:14px;color:var(--muted)">講座と試験の申し込みは、まだ始まっていません。始まるときに、いちばんにお知らせします。</p>
<p style="margin:0 0 8px"><a class="btn gold" style="width:100%" href="{data['line']}" target="_blank" rel="noopener">LINE で友だちになる</a></p>
<p style="margin:0 0 10px"><a class="btn line" style="width:100%" href="{r}login/?next={nxt}">メールで無料の会員登録</a></p>
<p style="margin:0;font-size:12.5px;color:var(--muted)">会員登録はメールアドレスだけ。パスワードは使いません。</p></div>"""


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
<p class="soon-note">講座の章は準備中です。できたものから、このページに並びます。いまは無料のサンプルと、シラバスを使えます。</p></section>
<section class="panel"><h2>{esc(s['title'])}</h2><div id="ch-sample" data-cert="{cid}" data-answers="{answers}"></div>
<p style="margin:12px 0 0"><a class="btn gold" href="{r}courses/{cid}/sample/">問題を解く</a></p></section>
</div><div>
<section class="panel"><h2>この講座について</h2><ul class="cert-list" style="font-size:14px">
<li><a href="{r}courses/{cid}/">{esc(c['cert'])}と講座の紹介</a></li>
<li><a href="{r}courses/{cid}/syllabus/">シラバス</a></li>
<li><a href="{r}my/plan/?course={cid}">会員プラン</a></li></ul></section>
<section class="panel"><h2>お知らせを受け取る</h2><p style="margin:-4px 0 12px;font-size:13.5px;color:var(--muted)">講座の公開や試験の申し込みが始まるときに、お知らせします。</p>
<a class="btn line" style="width:100%" href="{data['line']}" target="_blank" rel="noopener">LINE で友だちになる</a></section>
</div></div>"""
        b.member_page(path, "cert", c["course"], body, course=cid)
