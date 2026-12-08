"""LINE の1日1問（毎朝、友だち全員に1通）。

- 問題は無料の範囲だけ（scripts/ops/line_questions.mjs が講座のデータから出す）。会員の章の問題は送らない
- 1通に「昨日の答えと解説」と「今日の問題」を入れる（送る数は1日1通）
- 今月の送信の上限を超えそうなら送らない
- 公開リポジトリのログなので、数字は出さない
環境変数: LINE_CHANNEL_ACCESS_TOKEN
"""
import datetime as dt
import hashlib
import json
import os
import subprocess
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SITE = "https://spacify-jp.github.io/sdb-course/"
KEYS = "ABCD"
JST = dt.timezone(dt.timedelta(hours=9))


def api(path, body=None):
    req = urllib.request.Request("https://api.line.me/v2/bot/" + path, method="POST" if body is not None else "GET",
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": "Bearer " + os.environ["LINE_CHANNEL_ACCESS_TOKEN"],
                                          "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read()
        return json.loads(raw) if raw else {}


def questions():
    out = subprocess.run(["node", str(ROOT / "scripts/ops/line_questions.mjs")], capture_output=True, text=True, check=True).stdout
    qs = json.loads(out)
    return sorted(qs, key=lambda q: hashlib.sha256(q["id"].encode()).hexdigest())


def message(qs, n):
    q, y = qs[n % len(qs)], qs[(n - 1) % len(qs)] if n > 0 else None
    parts = []
    if y:
        yq = y["q"] if len(y["q"]) <= 40 else y["q"][:39] + "…"
        parts.append(f"【昨日の答え】「{yq}」\n{KEYS[y['answer']]}　{y['choices'][y['answer']]}\n{y['why']}")
    parts.append(f"【今日の1問】サテライトデータビジネス検定の範囲から（{q['where']}）\n{q['q']}\n\n" +
                 "\n".join(f"{KEYS[i]}　{c}" for i, c in enumerate(q["choices"])))
    parts.append(f"答えは明日の朝にお送りします。すぐ確かめたい方は、検定対策講座の無料の章でどうぞ\n{SITE}{q['link']}")
    # 3つの場面（先輩の代わり・自習の道筋・認定という物差し。eisei-kouza の patterns/persona.md）の一言を、曜日で回して添える
    wd = dt.datetime.now(JST).weekday()
    if wd == 1:
        parts.append("社内に先輩がいなくても、毎朝1問ずつ。衛星データの、先輩の代わりに。")
    elif wd == 3:
        parts.append(f"転職で、ひとりで学ぶ方へ：社内研修の外でも、学ぶ順番はここに\n{SITE}career/?from=LINE")
    elif wd == 5:
        parts.append(f"できる人を、物差しで示す。検定の勉強法はこちら\n{SITE}exam/?from=LINE")
    # 週に1回（月曜）だけ、ご意見の案内を添える（毎日だとうるさいため）
    if dt.datetime.now(JST).weekday() == 0:
        parts.append(f"ご意見・ご感想も歓迎です。このトークにそのまま送るか、こちらからどうぞ（1分・名前不要）\n{SITE}feedback/?from=LINE")
    return "\n\n".join(parts)


def main():
    cfg = json.loads((ROOT / "data/line-daily.json").read_text(encoding="utf-8"))
    today = dt.datetime.now(JST).date()
    start = dt.date.fromisoformat(cfg["start"])
    if "--check" in sys.argv:
        # 鍵が使えるかだけを確かめる（送らない。数字は出さない）
        api("message/quota")
        print("LINE の鍵は使えます")
        return
    if not cfg.get("on") or today < start:
        print("止めているか、開始日の前なので送らない")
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
    text = message(questions(), (today - start).days)
    if "--dry" in sys.argv:
        print(text)
        return
    api("message/broadcast", {"messages": [{"type": "text", "text": text}]})
    print("送った")


if __name__ == "__main__":
    main()
