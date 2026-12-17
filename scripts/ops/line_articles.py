"""LINE の記事の配信（火曜と金曜の朝、友だち全員に1通）。2026-12-08 に「毎朝1問」から切り替えた。

- 火曜は場面1（衛星データのことを、社内で聞ける人がいない）と ① 検定を受ける社会人、金曜は場面2（会社の研修がないので、ひとりで学ぶしかない）と ② 宇宙業界への転職を考えている人に向ける
  （正本は spacify-jp/eisei-kouza の patterns/persona.md）
- 記事はサイトの「市場を読む」の記事（ニュース・活用事例）。一覧は公開中のサイトの assets/articles-feed.json（scripts/build.py が作る）
- 前の配信の日から前の日までに出た記事から、読者に合う言葉が多いものを1本選ぶ（火曜は金〜月、金曜は火〜木。重ならない）。
  新しい記事が無い週は、活用事例を週ごとに順に送る
- 「合格できる」「転職できる」などの約束はしない。月の最初の配信にだけ、ご意見の案内を添える
- 今月の送信の上限を超えそうなら送らない。公開リポジトリのログなので、数字は出さない
- 2026-12-17 から、友だちが一人ずつ止められる（佐藤さんの依頼。LINE で「記事停止」かトークの下のボタン。表は supabase/line.sql の line_prefs）。
  止めた人がいなければ今までどおり全員に（broadcast）。いれば止めた人を除いて送る。除き方は、友だちの一覧が取れるアカウントなら一覧から（multicast）、
  取れなければ止めた人のオーディエンスを除くナローキャスト、それも送れなければ webhook が覚えている友だち（line_prefs）だけに送る
- 動かすのは非公開のリポジトリの .github/workflows/line-articles.yml（Supabase の鍵がそちらにあるため。このリポジトリを読み込んで動かす）
環境変数: LINE_CHANNEL_ACCESS_TOKEN、SUPABASE_URL、SUPABASE_SECRET_KEY
使い方: --check（鍵の確かめと下見）、--dry（下見だけ）、--date 2026-12-11（その日として下見）
"""
import datetime as dt
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SITE = "https://satellite-to-decision.com/"  # 正本は scripts/site_conf.py
JST = dt.timezone(dt.timedelta(hours=9))

# 読者ごとに、合う記事を選ぶ言葉（題名・説明・分類に出てくる数を数える）
WORDS = {
    1: ["SAR", "光学", "分解能", "観測", "解析", "補正", "軌道", "植生", "指数", "画像", "AI", "災害", "農業", "森林",
        "海", "水", "気象", "GIS", "地図", "データ", "JAXA", "法", "ルール"],
    2: ["企業", "会社", "スタートアップ", "資金", "提携", "契約", "協定", "市場", "事業", "参入", "採用", "サービス",
        "販売", "受注", "保険", "金融", "自治体", "商用", "ビジネス", "開始", "実証"],
}
# 3つの場面（scripts/build.py の SCENES の見出しとそろえる。困りごとの側の言い方で書く）：火曜は場面1、金曜は場面2
HEAD = {1: "衛星データのことを、社内で聞ける人がいない方へ", 2: "会社の研修がないので、ひとりで学ぶしかない方へ"}


# 記事の下に出す切り替えボタン（supabase/functions/line-webhook/index.ts の quick と同じ postback）
QUICK = {"items": [
    {"type": "action", "action": {"type": "postback", "label": "記事の配信を止める", "data": "articles=off", "displayText": "記事停止"}},
    {"type": "action", "action": {"type": "postback", "label": "配信の設定を見る", "data": "prefs=show", "displayText": "配信の設定"}},
]}


def api(path, body=None, method=None, headers=False):
    req = urllib.request.Request("https://api.line.me/v2/bot/" + path, method=method or ("POST" if body is not None else "GET"),
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": "Bearer " + os.environ["LINE_CHANNEL_ACCESS_TOKEN"],
                                          "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read()
        out = json.loads(raw) if raw else {}
        return (out, r.headers) if headers else out


def prefs():
    """(止めた人, webhook が覚えている受け取る友だち) を返す"""
    url, key = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SECRET_KEY")
    if not url or not key:
        raise SystemExit("Supabase の鍵が未設定なので送らない（記事の配信を止めた人に届いてしまうため）")
    req = urllib.request.Request(url + "/rest/v1/line_prefs?select=line_user_id,articles_on,following&limit=100000",
                                 headers={"apikey": key, "Authorization": "Bearer " + key})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            rows = json.loads(r.read())
    except urllib.error.HTTPError as e:
        if e.code != 404:   # 表がまだ無い（supabase/line.sql の後半を実行する前）ときだけ、だれも止めていない扱い
            raise
        rows = []
    off = {r["line_user_id"] for r in rows if not r["articles_on"]}
    known = {r["line_user_id"] for r in rows if r["articles_on"] and r["following"]}
    return off, known


def multicast(ids, messages):
    ids = sorted(ids)
    for i in range(0, len(ids), 500):
        api("message/multicast", {"to": ids[i:i + 500], "messages": messages})


def followers():
    """友だちの一覧（認証済み・プレミアムのアカウントだけ取れる）。取れなければ None"""
    ids, start = [], None
    try:
        while True:
            d = api("followers/ids?limit=1000" + (f"&start={start}" if start else ""))
            ids += d.get("userIds", [])
            start = d.get("next")
            if not start:
                return ids
    except urllib.error.HTTPError as e:
        if e.code in (403, 400):
            return None
        raise


def narrowcast_except(off, messages):
    """止めた人のオーディエンスを除いて全員に送る。送れたら True"""
    gid = None
    try:
        g = api("audienceGroup/upload", {"description": "記事の配信を止めた人", "audiences": [{"id": i} for i in sorted(off)]})
        gid = g["audienceGroupId"]
        for _ in range(30):
            if api(f"audienceGroup/{gid}")["audienceGroup"].get("status") == "READY":
                break
            time.sleep(5)
        _, h = api("message/narrowcast", {"messages": messages,
                                          "recipient": {"type": "operator", "not": {"type": "audience", "audienceGroupId": gid}}},
                   headers=True)
        rid = h.get("X-Line-Request-Id")
        for _ in range(36):
            time.sleep(5)
            p = api(f"message/progress/narrowcast?requestId={rid}")
            if p.get("phase") == "succeeded":
                return True
            if p.get("phase") == "failed":
                print("ナローキャストで送れなかった", p.get("errorCode"), (p.get("failedDescription") or "")[:80])
                return False
        print("ナローキャストの結果が分からない（届いている可能性があるので、ほかの送り方はしない）")
        return True
    except urllib.error.HTTPError as e:
        print("ナローキャストを使えなかった", e.code)
        return False
    finally:
        if gid:
            try:
                api(f"audienceGroup/{gid}", method="DELETE")
            except urllib.error.HTTPError:
                pass


SENDER = {"name": "サットAI", "iconUrl": SITE + "assets/brand/satai-icon.png"}   # 2026-12-18 話し手はサットAI（非公開のリポジトリの ops/persona/README.md）


def deliver(messages):
    messages = [{**m, "sender": SENDER} for m in messages]
    off, known = prefs()
    if not off:
        api("message/broadcast", {"messages": messages})
        return "全員に送った"
    ids = followers()
    if ids is not None:
        multicast(set(ids) - off, messages)
        return "止めた人を除いて送った（友だちの一覧から）"
    if narrowcast_except(off, messages):
        return "止めた人を除いて送った（ナローキャスト）"
    multicast(known - off, messages)
    return "止めた人を除いて、覚えている友だちに送った"


def articles():
    with urllib.request.urlopen(SITE + "assets/articles-feed.json", timeout=30) as r:
        return [a for a in json.loads(r.read())["articles"] if a.get("kind") in ("news", "cases") and a.get("date")]


def score(a, who):
    text = " ".join([a["title"], a.get("desc", "")] + list(a.get("tags", [])))
    return sum(text.count(w) for w in WORDS[who])


def pick(arts, today, who):
    """前の配信の日〜前の日に出た記事から1本。無ければ活用事例を週ごとに順に。"""
    back = 4 if today.weekday() == 1 else 3   # 火曜は金〜月、金曜は火〜木
    lo, hi = (today - dt.timedelta(days=back)).isoformat(), today.isoformat()
    new = [a for a in arts if lo <= a["date"] < hi]
    if new:
        best = max(new, key=lambda a: (score(a, who), a["kind"] == ("cases" if who == 1 else "news"), a["date"]))
        return best, len(new)
    cases = sorted((a for a in arts if a["kind"] == "cases"), key=lambda a: a["url"])
    if not cases:
        return None, 0
    n = today.isocalendar()
    return cases[(n.week * 2 + (who - 1)) % len(cases)], 0


def next_event(today):
    """月1回の無料勉強会（events/feed.json）。次の回が今日から8日以内なら、その回（2026-12-17）"""
    try:
        with urllib.request.urlopen(SITE + "events/feed.json", timeout=30) as r:
            ss = json.loads(r.read())["sessions"]
    except Exception:  # noqa: BLE001
        return None
    for s in ss:
        d = dt.date.fromisoformat(s["starts"][:10])
        if today <= d <= today + dt.timedelta(days=8):
            return s
    return None


def message(a, n_new, today, who):
    desc = a.get("desc", "").strip()
    if len(desc) > 90:
        desc = desc[:89] + "…"
    parts = [f"【{a['label']}】{HEAD[who]}\n{a['title']}" + (f"\n\n{desc}" if desc else "") + f"\n{SITE}{a['url']}?from=LINE"]
    if who == 1:
        parts.append("聞ける人がいないと、何から学べばよいかで迷いがちです。記事に出てくる衛星やデータの話は、サテライトデータビジネス検定の範囲とつながっています。"
                     f"基礎は無料の第1〜2章と用語集で\n{SITE}learn/?from=LINE")
    else:
        parts.append("研修がないと、何をどの順に学ぶかも自分で決めることになります。この記事の仕事に、自分の経験はどう当たる？ 経験と仕事の対応表と、業界の最初の言葉をまとめました\n"
                     f"{SITE}career/?from=LINE")
    ev = next_event(today)
    if ev:
        parts.append(f"無料勉強会のお知らせ　{ev['when']}\n「{ev['title']}」\n登録なしで参加でき、質問はその場でサットAIが答えます。このトークで「勉強会」と送ると、前日と当日にお知らせします\n"
                     f"{SITE}{ev['url']}?from=LINE")
    if n_new > 1:
        parts.append(f"ほかにも新しい記事があります\n{SITE}articles/all/?from=LINE")
    # 月の最初の配信にだけ、ご意見の案内（毎回だとうるさいため）
    if today.day <= (4 if today.weekday() == 1 else 3):
        parts.append(f"ご意見・ご感想も歓迎です。このトークにそのまま送るか、こちらからどうぞ（1分・名前不要）\n{SITE}feedback/?from=LINE")
    parts.append("記事の配信を止めるときは、下のボタンを押すか「記事停止」と送ってください。")
    return "\n\n".join(parts)


def main():
    cfg = json.loads((ROOT / "data/line-articles.json").read_text(encoding="utf-8"))
    today = dt.datetime.now(JST).date()
    if "--date" in sys.argv:
        today = dt.date.fromisoformat(sys.argv[sys.argv.index("--date") + 1])
    preview = "--check" in sys.argv or "--dry" in sys.argv
    if today.weekday() not in (1, 4) and not preview:
        print("配信の日（火・金）ではないので送らない")
        return
    who = 2 if today.weekday() == 4 else 1
    a, n_new = pick(articles(), today, who)
    text = message(a, n_new, today, who) if a else None
    if preview:
        if "--check" in sys.argv:
            api("message/quota")   # 鍵が使えるかだけ（数字は出さない）
            print("LINE の鍵は使えます")
        print(text or "送る記事が無い")
        return
    if not cfg.get("on"):
        print("止めているので送らない")
        return
    if not text:
        print("送る記事が無いので送らない")
        return
    if not os.environ.get("LINE_CHANNEL_ACCESS_TOKEN"):
        print("LINE の鍵が未設定")
        return
    # 上限の確かめ（友だちの数だけ通数を使う）
    quota = api("message/quota")
    used = api("message/quota/consumption").get("totalUsage", 0)
    day = (today - dt.timedelta(days=2)).strftime("%Y%m%d")
    fl = api(f"insight/followers?date={day}").get("followers") or 0
    if quota.get("type") == "limited" and used + max(fl, 1) > quota.get("value", 0):
        print("今月の送信の上限に近いので送らない")
        return
    print(deliver([{"type": "text", "text": text, "quickReply": QUICK}]))


if __name__ == "__main__":
    main()
