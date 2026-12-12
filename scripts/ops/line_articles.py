"""LINE の記事の配信（火曜と金曜の朝、友だち全員に1通）。2026-12-08 に「毎朝1問」から切り替えた。

- 火曜は場面1（衛星データのことを、社内で聞ける人がいない）と ① 検定を受ける社会人、金曜は場面2（会社の研修がないので、ひとりで学ぶしかない）と ② 宇宙業界への転職を考えている人に向ける
  （正本は spacify-jp/eisei-kouza の patterns/persona.md）
- 記事はサイトの「市場を読む」の記事（ニュース・活用事例）。一覧は公開中のサイトの assets/articles-feed.json（scripts/build.py が作る）
- 前の配信の日から前の日までに出た記事から、読者に合う言葉が多いものを1本選ぶ（火曜は金〜月、金曜は火〜木。重ならない）。
  新しい記事が無い週は、活用事例を週ごとに順に送る
- 「合格できる」「転職できる」などの約束はしない。月の最初の配信にだけ、ご意見の案内を添える
- 今月の送信の上限を超えそうなら送らない。公開リポジトリのログなので、数字は出さない
環境変数: LINE_CHANNEL_ACCESS_TOKEN
使い方: --check（鍵の確かめと下見）、--dry（下見だけ）、--date 2026-12-11（その日として下見）
"""
import datetime as dt
import json
import os
import sys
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


def api(path, body=None):
    req = urllib.request.Request("https://api.line.me/v2/bot/" + path, method="POST" if body is not None else "GET",
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": "Bearer " + os.environ["LINE_CHANNEL_ACCESS_TOKEN"],
                                          "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read()
        return json.loads(raw) if raw else {}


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
    if n_new > 1:
        parts.append(f"ほかにも新しい記事があります\n{SITE}articles/all/?from=LINE")
    # 月の最初の配信にだけ、ご意見の案内（毎回だとうるさいため）
    if today.day <= (4 if today.weekday() == 1 else 3):
        parts.append(f"ご意見・ご感想も歓迎です。このトークにそのまま送るか、こちらからどうぞ（1分・名前不要）\n{SITE}feedback/?from=LINE")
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
    api("message/broadcast", {"messages": [{"type": "text", "text": text}]})
    print("送った")


if __name__ == "__main__":
    main()
