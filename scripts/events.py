"""月1回の無料勉強会（events/。2026-12-17 佐藤さんの依頼「決まった日に集まる場を自動化して」）。

形（佐藤さんの決定「録画を流して、かつ質問はサットAIに」）
- 講義はスライドと合成音声（声は阿井田茂。音声が無い回は字幕だけで進む）。決まった時刻にサイトで一斉に流す。
  途中から入った人は、その時点から一緒に聞く。終わったあとは、だれでも最初から見られる（見逃し配信）
- 質問は、その場でサットAIが答える（ai/?about=events/<回>/。札が付き、この回の台本を先に使って答える）
- 講義のあと、確かめの3問と次の一歩

回の決め方（人の手なしで毎月回る）
- data/events.json の rule（第 nth の weekday の time。weekday は月曜=0）で、毎月の日が決まる。回の id は YYYY-MM
- その月の話（talk）は plan にあればそれ。無ければ、台本のある話から順番にアンコールを当てる
- 台本は course/events/<talk>.yaml（事実は講座の無料の範囲の本文にあることだけ）。音声は assets/events/<talk>/sNN.mp3 と index.json
  （scripts/make_event_audio.py。.github/workflows/event-audio.yml がプルリクエストで作る）
- 申し込みは Supabase の event_signups（supabase/events.sql）。前日・当日・あとの案内のメールと LINE は、
  非公開のリポジトリの ops/events/run.py（1時間ごと。止めるのは ops/switches.json の events）
- events/feed.json は、LINE（line-webhook の「勉強会」）と ops/events/run.py と記事の配信が読む

作るページ　events/（トップ）、events/<YYYY-MM>/（各回の会場。予定・配信中・見逃し配信を時刻で切り替える）、
  events/<YYYY-MM>/event.ics（カレンダーに入れる）、events/cancel/（申し込みの取り消し）、events/feed.json
"""
import calendar
import datetime as dt
import html
import json
import re

import yaml

E = html.escape
JST = dt.timezone(dt.timedelta(hours=9))
CPS = 6.5          # 音声が無いとき、字幕を1秒に読む文字数の目安（合成音声の速さ 1.1 に近い）
AHEAD = 3          # 何か月先までの回を作るか


def conf(root):
    f = root / "data" / "events.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else None


def talks(root, c):
    out = {}
    for t in c.get("talks", []):
        f = root / t["script"]
        if not f.exists():
            continue
        d = yaml.safe_load(f.read_text(encoding="utf-8"))
        d["id"] = t["id"]
        aud = root / "assets" / "events" / t["id"] / "index.json"
        a = json.loads(aud.read_text(encoding="utf-8")) if aud.exists() else {}
        secs = a.get("slides", {})
        for i, s in enumerate(d["slides"]):
            sid = f"s{i + 1:02d}"
            s["id"] = sid
            s["sec"] = int(secs.get(sid) or round(len(re.sub(r"\s", "", s["say"])) / CPS + 2))
            s["audio"] = f"assets/events/{t['id']}/{sid}.mp3" if sid in secs else ""
        d["voice"] = a.get("credit", "")
        d["total"] = sum(s["sec"] for s in d["slides"])
        out[t["id"]] = d
    return out


def nth_weekday(y, m, nth, wd):
    first = dt.date(y, m, 1)
    return first + dt.timedelta(days=(wd - first.weekday()) % 7 + 7 * (nth - 1))


def months(first, last):
    y, m = map(int, first.split("-"))
    while (y, m) <= last:
        yield y, m
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)


def slots(root, today=None):
    """回の一覧（古い順）。過去の回と、AHEAD か月先までの回"""
    c = conf(root)
    if not c or not c.get("on"):
        return c, {}, []
    tk = talks(root, c)
    ready = [t["id"] for t in c.get("talks", []) if t["id"] in tk]
    if not ready:
        return c, tk, []
    today = today or dt.datetime.now(JST).date()
    y, m = today.year, today.month + AHEAD
    y, m = y + (m - 1) // 12, (m - 1) % 12 + 1
    rule, out, seen, k = c["rule"], [], set(), 0
    hh, mm = map(int, rule["time"].split(":"))
    for yy, mo in months(rule["first"], (y, m)):
        sid = f"{yy}-{mo:02d}"
        talk = c.get("plan", {}).get(sid)
        if talk not in tk:
            talk = ready[k % len(ready)]
            k += 1
        d = nth_weekday(yy, mo, rule["nth"], rule["weekday"])
        start = dt.datetime(d.year, d.month, d.day, hh, mm, tzinfo=JST)
        t = tk[talk]
        out.append({"id": sid, "talk": talk, "title": t["title"], "encore": talk in seen, "date": d,
                    "starts": start, "ends": start + dt.timedelta(seconds=t["total"])})
        seen.add(talk)
    return c, tk, out


def jdate(d):
    return f"{d.year}年{d.month}月{d.day}日（{'月火水木金土日'[d.weekday()]}）"


def when(s):
    return f"{jdate(s['date'])} {s['starts']:%H:%M}〜（約{-(-int((s['ends'] - s['starts']).total_seconds()) // 60)}分）"


def ics(s, url):
    z = lambda t: t.astimezone(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")  # noqa: E731
    esc = lambda x: x.replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;")  # noqa: E731
    return "\r\n".join(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Satellite to Decision//events//JA", "METHOD:PUBLISH", "BEGIN:VEVENT",
                        f"UID:event-{s['id']}@satellite-to-decision.com", f"DTSTAMP:{z(dt.datetime.now(JST))}",
                        f"DTSTART:{z(s['starts'])}", f"DTEND:{z(s['ends'] + dt.timedelta(minutes=10))}",
                        f"SUMMARY:{esc('衛星データの無料勉強会　' + s['title'])}", f"URL:{url}", f"DESCRIPTION:{esc('会場はこちら ' + url)}",
                        "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", "DESCRIPTION:まもなく無料勉強会", "END:VALARM",
                        "END:VEVENT", "END:VCALENDAR", ""])


def signup_box(r, sid, title):
    return f"""<div class="ev-signup" data-session="{E(sid)}">
<h2>申し込む（無料）</h2>
<p>前日と当日に、会場のリンクをお送りします。登録しなくても、当日この会場のページを開けば参加できます。</p>
<form class="ev-form"><label>メールアドレス<input type="email" name="email" required maxlength="200" autocomplete="email" placeholder="you@example.com"></label>
<label class="ev-chk"><input type="checkbox" name="every" checked> 毎月の勉強会の案内も受け取る</label>
<button class="btn gold" type="submit">申し込む</button><p class="ev-msg" aria-live="polite"></p></form>
<p class="ev-or">LINE で受け取るときは、<a href="https://line.me/R/ti/p/@690hrwei" target="_blank" rel="noopener">友だちに追加</a>して「勉強会」と送ってください。</p>
<p class="ev-fine"><a href="{r}events/{E(sid)}/event.ics" download>カレンダーに入れる（.ics）</a>　取り消しは、お送りするメールのリンクからできます。メールアドレスは勉強会の案内にだけ使います（<a href="{r}privacy/">プライバシーポリシー</a>）。</p>
</div>"""


def build(b):
    c, tk, ss = slots(b.ROOT)
    if not ss:
        return
    now = dt.datetime.now(JST)
    nxt = next((s for s in ss if s["ends"] > now), None)
    past = [s for s in ss if s["ends"] <= now]
    css = "assets/events.css"
    feed = [{"id": s["id"], "talk": s["talk"], "title": s["title"], "encore": s["encore"], "starts": s["starts"].isoformat(),
             "ends": s["ends"].isoformat(), "when": when(s), "url": f"events/{s['id']}/", "lead": tk[s["talk"]]["lead"]} for s in ss]
    b.write("events/feed.json", json.dumps({"name": c["name"], "rule": c.get("copy", ""), "sessions": feed}, ensure_ascii=False, indent=1))

    # トップ
    path = "events/index.html"
    r = b.rel(path)
    up = [s for s in ss if s["ends"] > now]
    nx = ""
    if nxt:
        t = tk[nxt["talk"]]
        nx = f"""<div class="ev-next"><p class="ev-when">次回　{E(when(nxt))}{'<span class="ev-tag">アンコール</span>' if nxt['encore'] else ''}</p>
<h2><a href="{r}events/{nxt['id']}/">{E(nxt['title'])}</a></h2><p>{E(t['lead'])}</p><p class="ev-for">こんな方に　{E(t.get('for', ''))}</p>
<p><a class="btn gold big" href="{r}events/{nxt['id']}/">会場のページへ</a></p></div>
{signup_box(r, nxt['id'], nxt['title'])}"""
    rows = lambda lst: "".join(  # noqa: E731
        f'<li><a href="{r}events/{s["id"]}/"><span class="ev-d">{E(jdate(s["date"]))}</span><b>{E(s["title"])}</b>'
        f'{"<span class=ev-tag>アンコール</span>" if s["encore"] else ""}</a></li>' for s in lst)
    body = b.pagehead(c["name"], E(c.get("copy", "")) + "。登録なしで参加でき、終わったあとは見逃し配信で最初から見られます。",
                      crumbs=((r, "トップ"), (r + "courses/", "学ぶ"), ("", "無料勉強会")), eyebrow="Study session") + f"""
<div class="narrow ev">
{nx}
<h2>どんな勉強会か</h2>
<ul class="ev-how"><li><b>10分ほどの講義</b>スライドと音声で、衛星データの要点をひとつ。決まった時刻に、参加する人みんなで一緒に聞きます。途中からでも入れます。</li>
<li><b>質問はサットAIに</b>分からない言葉や「自分の仕事ならどうなる？」は、講義の途中でもサットAIに聞けます。この回の内容をふまえて、その場で答えます。</li>
<li><b>確かめの3問</b>講義のあとに3問。答えと解説がすぐ出ます。</li>
<li><b>見逃し配信</b>終わったあとは、いつでも最初から見られます。</li></ul>
<p class="ev-fine">{E(c.get("voice", ""))}。中身は講座の無料の章にもとづいています。</p>
{f'<h2>この先の予定</h2><ul class="ev-list">{rows(up[1:])}</ul>' if len(up) > 1 else ''}
{f'<h2>見逃し配信</h2><ul class="ev-list">{rows(reversed(past))}</ul>' if past else ''}
</div>"""
    b.pub_page(path, f"{c['name']}（毎月・オンライン・登録なしで参加できます）",
               "衛星データの要点を、毎月1回10分ほどの講義で学ぶ無料のオンライン勉強会。質問はその場でサットAIが答えます。見逃し配信あり。",
               body, "courses/", extra_head=f'<link rel="stylesheet" href="{r}{css}">\n', scripts=("assets/events.js",))

    # 各回の会場
    for s in ss:
        if s["starts"] > now + dt.timedelta(days=95):
            continue
        t = tk[s["talk"]]
        path = f"events/{s['id']}/index.html"
        r = b.rel(path)
        url = b.SITE_URL + f"events/{s['id']}/"
        b.write(f"events/{s['id']}/event.ics", ics(s, url))
        data = {"id": s["id"], "starts": s["starts"].isoformat(), "ends": s["ends"].isoformat(), "title": s["title"],
                "slides": [{"h": x["h"], "pts": x.get("pts", []), "say": x["say"].strip(), "sec": x["sec"], "audio": x["audio"]} for x in t["slides"]],
                "quiz": t.get("quiz", []), "next_session": None}
        later = next((x for x in ss if x["starts"] > s["starts"] and x["ends"] > now), None)
        if later:
            data["next_session"] = {"id": later["id"], "title": later["title"], "when": when(later)}
        src = t.get("source") or {}
        nexts = "".join(f'<li><a href="{r}{E(u)}">{E(lb)}</a></li>' for lb, u in t.get("next", []))
        script = "".join(f'<section><h3>{i + 1}. {E(x["h"])}</h3><p>{E(x["say"].strip())}</p></section>' for i, x in enumerate(t["slides"]))
        about = f"events/{s['id']}/"
        body = b.pagehead(s["title"], f'{E(when(s))}{"　アンコール" if s["encore"] else ""}',
                          crumbs=((r, "トップ"), (r + "events/", "無料勉強会"), ("", f"{s['date'].year}年{s['date'].month}月の回")), eyebrow="Study session") + f"""
<div class="narrow ev">
<p class="ev-lead">{E(t['lead'])}</p>
<div id="ev-stage" class="ev-stage" aria-live="polite"><noscript><p>会場は JavaScript を使います。下の台本は読めます。</p></noscript></div>
<div class="ev-ask">{b.ask_ai(r, about, s['title'], kind="勉強会", label="この回についてサットAIに質問する")}<p class="ev-fine">講義の途中でも聞けます。この回の台本をふまえて、その場で答えます。</p></div>
<div id="ev-quiz" class="ev-quiz" hidden></div>
<div id="ev-signup-slot">{signup_box(r, s['id'], s['title'])}</div>
<div class="ev-nextstep"><h2>次の一歩</h2><ul>{nexts}</ul>
<p class="ev-fine">もとになった本文　<a href="{r}{E(src.get('url', ''))}">{E(src.get('label', ''))}</a>　ご意見は<a href="{r}feedback/?from=event-{s['id']}">こちら</a>（1分・名前不要）</p></div>
<details class="ev-script"><summary>この回の台本（字幕）を読む</summary>{script}</details>
<p class="ev-fine">{E(c.get('voice', ''))}。</p>
</div>
<script>window.EVENT = {json.dumps(data, ensure_ascii=False)};</script>"""
        b.pub_page(path, f"{s['title']}｜{c['name']}", t["lead"], body, "courses/",
                   extra_head=f'<link rel="stylesheet" href="{r}{css}">\n', scripts=("assets/events.js", "assets/ask-ai.js"))

    # 取り消し
    path = "events/cancel/index.html"
    r = b.rel(path)
    body = b.pagehead("勉強会の申し込みの取り消し", crumbs=((r, "トップ"), (r + "events/", "無料勉強会"), ("", "取り消し"))) + """
<div class="narrow ev"><div id="ev-cancel" class="ev-signup"><p>取り消しています…</p></div></div>"""
    b.pub_page(path, "勉強会の申し込みの取り消し", "無料勉強会の申し込みと、毎月の案内を取り消します。", body, "",
               extra_head=f'<meta name="robots" content="noindex">\n<link rel="stylesheet" href="{r}{css}">\n', scripts=("assets/events.js",))
