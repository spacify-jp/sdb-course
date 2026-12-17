"""分野の講座（観測・測位・通信・気象。2026-12-15。分野をまたぐ衛星開発の基礎講座と宇宙輸送の技術とビジネス講座は 2026-12-17）のページと学習画面のデータを作る。build.py から呼ぶ。

もとのデータ（決まりは docs/field-courses.md）：
  course/fields/<id>/course.json   講座の紹介と目次
  course/fields/<id>/ch01.json     第1章（無料。このリポジトリに置いてよい）
第2章から（会員）は非公開の spacify-jp/sdb-course-private の course/fields/<id>/chNN.json。
そちらの scripts/upload.py が Supabase の course_files に name=<id>-chNN、course=sdb で載せる。

作るもの：
  courses/<id>/                   講座の紹介（公開側）
  learn/<id>/                     学習画面（learn/engine.js。data-course=<id>）
  course/fields/<id>/course.js    目次（window.COURSE）
  course/fields/<id>/ch01.js      第1章
"""
import json
import re

import study_time  # 講座の学習の目安（scripts/study_time.py）

ORDER = ["eo-basic", "gnss-basic", "gnss-biz", "satcom-basic", "satcom-biz", "wx-basic", "wx-data", "satdev-basic", "space-dc", "space-transport"]
PRICE = "月額1,480円・税込。全講座見放題"


def load(root):
    """そろっている講座（course.json と ch01.json がある）だけを、決まった順で返す"""
    base = root / "course" / "fields"
    out = []
    if not base.exists():
        return out
    ids = [d.name for d in base.iterdir() if d.is_dir()]
    for cid in sorted(ids, key=lambda x: (ORDER.index(x) if x in ORDER else len(ORDER), x)):
        d = base / cid
        if not (d / "course.json").exists() or not (d / "ch01.json").exists():
            continue
        try:
            c = json.loads((d / "course.json").read_text(encoding="utf-8"))
            ch1 = json.loads((d / "ch01.json").read_text(encoding="utf-8"))
        except ValueError:
            continue
        c["id"] = cid
        c["_ch01"] = ch1
        out.append(c)
    return out


def _js(o):
    return json.dumps(o, ensure_ascii=False, indent=1).replace("</", "<\\/")


def course_obj(c):
    cid, title = c["id"], c["title"]
    chs = c["chapters"]
    chapters = [{"id": x["id"], "no": x["no"], "subject": 0, "title": x["title"], "file": f"{x['id']}.js", "paid": x["no"] > 1,
                 "sections": x.get("sections", []), "keywords": [], "time": x.get("time", "")} for x in chs]
    return {
        "title": title,
        "unit": "章",
        "lead": c["lead"],
        "disclaimer": f"<b>{title}</b>　第1章は無料。第2章からは会員プラン（{PRICE}）で読めます。運営会社はSpacify合同会社です",
        "pace": {"sec": 72, "text": "章末テストは、1問70秒ほどを目安に解いてください。"},
        "lockText": f"第2章から先は、会員プラン（{PRICE}。検定対策講座・独自資格の講座・業界別レポート・サットAIも使えます）の方が読めます。第1章は、ログインしなくても無料で読めます。",
        "freeLink": [f"learn/{cid}/#ch01", "無料の第1章を読む"],
        # 講座のホームは学習画面の中（learn/<id>/。続きから・章ごとの進み具合）。紹介のページ courses/<id>/ はフッターから
        "home": f"learn/{cid}/",
        "homeLabel": "講座のホーム",
        "learnHome": True,
        "allAccess": True,
        "metaLine": [f"全{len(chs)}章", "第1章は無料", f"公開中 {len(chs)}章"],
        "site": {"operator": "運営会社　Spacify合同会社　" + title},
        "subjects": [],
        # 分野の講座には資格もシラバスのページも無いので、独自資格の講座のフッターを使わない（data-root は ../../ で決まっている）
        "footer": (f'<nav><a href="../../learn/{cid}/">講座のホーム</a><a href="../../courses/{cid}/">講座の紹介</a><a href="../../my/plan/">会員プラン</a>'
                   f'<a href="#glossary">用語集</a><a href="../../my/guide/">操作ガイド</a><a href="../../feedback/?from={cid}">ご意見を送る</a><a href="../../terms/">利用規約</a>'
                   f'<a href="../../privacy/">プライバシーポリシー</a><a href="../../legal/">特定商取引法に基づく表示</a><a href="../../contact/">お問い合わせ</a></nav>'
                   f'<p>運営会社　Spacify合同会社　{title}</p>'),
        "chapters": chapters,
    }


def glossary(c):
    """講座の言葉（いまは無料の第1章の glossary だけ。会員の章の言葉は非公開のリポジトリにある）。
    学習画面の用語集（learn/<id>/#glossary）と、紹介のページの「この講座で出てくる言葉」に使う（2026-12-15 成長の打ち手）"""
    ch1 = c["_ch01"]
    return [{"term": g["term"], "ch": ch1.get("id", "ch01"), "step": g.get("step", ""), "summary": g["summary"]}
            for g in ch1.get("glossary", []) if g.get("term") and g.get("summary")]


def field_news(b, c, r, n=3):
    """この分野の新しいニュース・活用事例（build.py の FIELD_ARTS。言葉で振り分けた fields_of と同じ）。
    学んだ仕組みが、いま現場のどこで使われているかを講座の紹介から見られるように（2026-12-17 成長の打ち手）。
    分野をまたぐ講座と、記事が無い分野（通信など）には出さない"""
    arts = getattr(b, "FIELD_ARTS", {}).get(c["field"], []) if c["field"] in ("eo", "gnss", "com", "wx") else []
    if c["field"] == "eo":   # 観測はほかの分野に入らない記事も既定で入るので、題名に観測の言葉がある記事だけにする
        arts = [a for a in arts
                if re.search(r"衛星画像|衛星データ|SAR|光学|観測|干渉|Sentinel|Landsat|だいち", a["title"]) and "仕事で言うと" not in a["title"]]
    if not arts:
        return ""
    esc = b.esc
    fname = b.FIELD_NAME.get(c["field"], "")
    kind = {"news": "ニュース", "cases": "活用事例"}
    items = "".join(f'<li style="padding:8px 0;border-bottom:1px solid #e3e8ef"><a href="{r}{a["url"]}">{esc(a["title"].replace("：", "　"))}</a>'
                    f'<br><small style="color:var(--muted)">{kind.get(a["kind"], "")}　{esc(a["date"])}</small></li>' for a in arts[:n])
    # 測位・通信・気象は news/?f= に古い記事まで全部出る。観測は多いので、記事の一覧（articles/all/）へ
    if c["field"] == "eo":
        more = f'<p style="margin:10px 0 0;font-size:14px"><a href="{r}articles/all/">ニュースと活用事例の一覧を見る</a></p>'
    else:
        more = f'<p style="margin:10px 0 0;font-size:14px"><a href="{r}news/?f={c["field"]}">{esc(fname)}のニュースと活用事例をすべて見る（{len(arts)}本）</a></p>' if len(arts) > n else ""
    return (f'<h2 class="cert-h" id="news">{esc(fname)}の、いまの動き</h2>'
            f'<p style="margin:0 0 6px;font-size:14px;color:var(--muted)">講座で学ぶ仕組みが、いま現場でどう使われているか。新しいニュースと活用事例です（無料・出典つき）。</p>'
            f'<ul style="list-style:none;margin:0;padding:0">{items}</ul>{more}')


def build(b):
    esc = b.esc
    for c in load(b.ROOT):
        cid, title = c["id"], c["title"]
        b.write(f"course/fields/{cid}/course.js", f"// {title}の目次。scripts/fields.py が course/fields/{cid}/course.json から作る\nwindow.COURSE = " + _js(course_obj(c)) + ";\n"
                + "window.GLOSSARY = " + _js(glossary(c)) + ";\n")
        b.write(f"course/fields/{cid}/ch01.js", f"// {title} 第1章（無料）。scripts/fields.py が ch01.json から作る\n(function(){{\nSDB.registerChapter(" + _js(c["_ch01"]) + ");\n})();\n")
        b.learn_shell(f"learn/{cid}/index.html", title, cid, f"course/fields/{cid}/course.js", base=f"course/fields/{cid}/")

        path = f"courses/{cid}/index.html"; r = b.rel(path)
        fname = b.FIELD_NAME.get(c["field"], "")
        who = "".join(f"<li>{esc(x)}</li>" for x in c["who"])
        goals = "".join(f"<li>{esc(x)}</li>" for x in c["goals"])
        toc = []
        for x in c["chapters"]:
            free = x["no"] == 1
            tag = f'<span class="tag {"gold" if free else "gray"}">{"無料" if free else "会員"}</span>'
            secs = "".join(f"<li>{esc(s)}</li>" for s in x.get("sections", []))
            link = f'<a href="{r}learn/{cid}/#{x["id"]}">第{x["no"]}章 {esc(x["title"])}</a>'
            tm = f'<small style="color:var(--muted)">　{esc(x["time"])}</small>' if x.get("time") else ""
            toc.append(f'<div class="panel" style="margin:0 0 10px"><h3 style="font-size:16px;margin:0 0 6px">{tag}　{link}{tm}</h3>'
                       f'<details><summary style="font-size:14px;cursor:pointer">この章で学ぶこと</summary><ol style="margin:8px 0 0;font-size:14px">{secs}</ol></details></div>')
        gl = glossary(c)
        words = ""
        if gl:
            items = "".join(f'<div style="padding:10px 0;border-bottom:1px solid #e3e8ef"><b>{esc(g["term"])}</b>'
                            f'<p style="margin:4px 0 2px">{esc(g["summary"])}</p>'
                            f'<a style="font-size:13.5px" href="{r}learn/{cid}/#{g["ch"]}{"/" + g["step"] if g["step"] else ""}">第1章の本文で読む（無料）</a></div>' for g in gl)
            words = (f'<h2 class="cert-h" id="words">この講座で出てくる言葉（第1章から{len(gl)}語）</h2>'
                     f'<p style="margin:0 0 6px;font-size:14px;color:var(--muted)">一言の説明は、講座の本文の言葉にそろえています。学習画面の<a href="{r}learn/{cid}/#glossary">用語集</a>でも探せます。</p>'
                     f'<div>{items}</div>')
        side = f"""<div class="panel prereg"><p class="eyebrow">Start</p><h2 style="font-size:20px;margin:0 0 6px">この講座で学ぶ</h2>
<p style="margin:0 0 8px"><a class="btn gold" style="width:100%" href="{r}learn/{cid}/#ch01">無料の第1章を読む</a></p>
<p id="fc-resume" hidden style="margin:0 0 10px"><a class="btn line" style="width:100%" href="{r}learn/{cid}/">続きから学ぶ（進み具合を見る）</a></p>
<p style="margin:0 0 6px;font-size:14px"><span style="color:var(--muted)">第2章からは会員プラン（{PRICE}）で読めます。いつでも解約できます</span></p>
<p style="margin:0 0 12px"><a class="btn line" style="width:100%" href="{r}my/plan/">会員プランに申し込む</a></p>
<p style="margin:0;font-size:13px;color:var(--muted)">分からないところは、<a href="{r}ai/">サットAIに聞く</a>で、講座の中身をもとに出典つきで答えます。</p></div>"""
        crumbs = ((r, "トップ"), (f"{r}courses/", "学ぶ"))
        body = b.pagehead(title, esc(c["lead"]), crumbs, ("分野をまたぐ講座" if c["field"] == "cross" else f"{fname}の講座") if fname else "Course", team=True) + f"""
<div class="wrap" style="padding-top:22px;padding-bottom:60px"><div class="m-cols wide-side"><div>
<p class="cert-tag"><span class="dd-field f-{c['field']}">{esc(fname)}</span>　{esc(c['card'])}</p>
{study_time.panel(study_time.field_course(c), esc)}
<h2 class="cert-h">こんな方に</h2><ul class="cert-list">{who}</ul>
<h2 class="cert-h">学ぶと、できること</h2><ul class="cert-list">{goals}</ul>
<h2 class="cert-h">講座の中身（全{len(c['chapters'])}章）</h2>
<p style="margin:0 0 10px;font-size:14px;color:var(--muted)">どの章も、短い説明のステップ、例題、よくある誤解の○✕、章末テストでできています。本文の数字と制度には、各章の終わりに出典（一次資料）を付けています。</p>
{''.join(toc)}
{words}
{field_news(b, c, r)}
<p class="cert-op">{esc(title)}は、Satellite to Decision（Spacify合同会社が運営）が作り、運営しています。内容は作成時点のものです。制度やサービスの最新の情報は、各章の出典の提供元で確かめてください。</p>
</div><div><div style="position:sticky;top:84px">{side}</div></div></div></div>
<script>/* 学んだことがある人には「続きから」を出す（学習画面の記録 sdb-cert-<講座>-last。S2D.store だけで読む） */
addEventListener("DOMContentLoaded", function(){{ try {{ if (window.S2D && S2D.store.get("sdb-cert-{cid}-last", null)) document.getElementById("fc-resume").hidden = false; }} catch(e) {{}} }});</script>"""
        ld = ""
        if gl:
            ld = ('<script type="application/ld+json">' + json.dumps({"@context": "https://schema.org", "@type": "DefinedTermSet", "name": f"{title}の言葉",
                  "hasDefinedTerm": [{"@type": "DefinedTerm", "name": g["term"], "description": g["summary"]} for g in gl]}, ensure_ascii=False).replace("</", "<\\/") + "</script>\n")
        b.pub_page(path, title, f"{title}。{c['card']}", body, "courses/", extra_head=ld)
