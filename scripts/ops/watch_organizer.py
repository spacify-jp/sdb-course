"""検定の主催者サイトの変化を見張る（毎日）。

主催者サイトは画面をブラウザで組み立てる作りなので、ブラウザ（Playwright）で開いて本文を読む。
前回の本文（state/organizer.json。Actions のキャッシュで引き継ぐ）と比べ、
変わったページと、日付を含む行の増減を運営のアドレスにメールで知らせる。
変化がなければ何も送らない。

  RESEND_API_KEY  メールの送信
  DRY_RUN=1       送らずに結果を表示する
"""
import datetime as dt
import difflib
import hashlib
import html
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

BASE = "https://sdba-kentei.studio.site"
PAGES = ["/", "/info", "/2", "/2-1", "/2-1-1"]
STATE = Path("state/organizer.json")
TO = os.environ.get("REPORT_TO", "customer.hub@satellite-to-decision.com")
FROM = "Satellite to Decision <customer.hub@satellite-to-decision.com>"
DATE_RE = re.compile(r"(20\d\d年\s*\d{1,2}月(\s*\d{1,2}日)?|\d{1,2}月\s*\d{1,2}日|受検料|申込|締切|開催|実施|延期|中止)")


def read_pages():
    from playwright.sync_api import sync_playwright

    out = {}
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page()
        for path in PAGES:
            try:
                pg.goto(BASE + path, wait_until="networkidle", timeout=60000)
                pg.wait_for_timeout(1500)
                text = pg.inner_text("body")
                # 新しいページへのリンクも見る
                links = sorted({h.split("#")[0] for h in pg.eval_on_selector_all("a", "els => els.map(e => e.href)")
                                if h.startswith(BASE)})
                out[path] = {"text": re.sub(r"[ \t]+", " ", text).strip(), "links": links}
            except Exception as e:  # noqa: BLE001
                out[path] = {"error": type(e).__name__}
        b.close()
    return out


def key_lines(text):
    return [ln.strip() for ln in text.splitlines() if ln.strip() and DATE_RE.search(ln)]


def compare(old, new):
    changes = []
    for path, cur in new.items():
        prev = old.get(path)
        if "error" in cur:
            changes.append((path, "読めませんでした（" + cur["error"] + "）", [], []))
            continue
        if not prev or "text" not in prev:
            continue  # 初回は控えを作るだけ
        if hashlib.sha256(prev["text"].encode()).digest() == hashlib.sha256(cur["text"].encode()).digest():
            continue
        a, b = key_lines(prev["text"]), key_lines(cur["text"])
        added = [x for x in b if x not in a]
        removed = [x for x in a if x not in b]
        diff = list(difflib.unified_diff(prev["text"].splitlines(), cur["text"].splitlines(), lineterm="", n=0))
        body_changes = [d for d in diff if d[:1] in "+-" and not d.startswith(("+++", "---"))][:30]
        new_links = [l for l in cur.get("links", []) if l not in prev.get("links", [])]
        note = "本文が変わりました" + (f"。新しいリンク：{', '.join(new_links)}" if new_links else "")
        keys = [("+", x) for x in added] + [("-", x) for x in removed]
        changes.append((path, note, keys, body_changes))
    return changes


def send(changes):
    E = html.escape
    parts = ["<div style=\"font-family:'Hiragino Sans','Helvetica Neue',Arial,Meiryo,sans-serif;color:#12314f;max-width:640px\">",
             "<h1 style='font-size:19px'>検定の主催者サイトが変わりました</h1>",
             "<p>日程・受検料・申込の変更なら、講座のサイトと案内（よくある質問、記事、LINE）を合わせて直す必要があります。</p>"]
    for path, note, keys, body in changes:
        parts.append(f"<h2 style='font-size:16px'><a href='{BASE}{E(path)}'>{E(BASE + path)}</a></h2><p>{E(note)}</p>")
        if keys:
            parts.append("<p><b>日付・申込などを含む行</b></p><ul>"
                         + "".join(f"<li>{'増えた' if s == '+' else '消えた'}：{E(x)}</li>" for s, x in keys) + "</ul>")
        if body:
            parts.append("<pre style='font-size:12px;white-space:pre-wrap;background:#f4f6f8;padding:8px'>"
                         + E("\n".join(body)) + "</pre>")
    parts.append(f"<p style='color:#777;font-size:12px'>{dt.datetime.now(dt.timezone(dt.timedelta(hours=9))):%Y-%m-%d %H:%M} に自動で確かめました。</p></div>")
    if os.environ.get("DRY_RUN"):
        print("\n".join(parts))
        return
    data = json.dumps({"from": FROM, "to": [TO], "subject": "【見張り】検定の主催者サイトが変わりました", "html": "".join(parts)}).encode()
    r = urllib.request.Request("https://api.resend.com/emails", data=data, method="POST", headers={
        "Authorization": f"Bearer {os.environ['RESEND_API_KEY']}", "Content-Type": "application/json", "User-Agent": "sdb-ops"})
    urllib.request.urlopen(r, timeout=30).read()


def main():
    new = read_pages()
    old = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {}
    changes = compare(old, new)
    ok = {k: v for k, v in new.items() if "error" not in v}
    merged = dict(old, **ok)  # 読めなかったページは前回の控えを残す
    STATE.parent.mkdir(exist_ok=True)
    STATE.write_text(json.dumps(merged, ensure_ascii=False), encoding="utf-8")
    real = [c for c in changes if not c[1].startswith("読めません")]
    errors = [c for c in changes if c[1].startswith("読めません")]
    print(f"ページ {len(new)}、変化 {len(real)}、読めなかった {len(errors)}、初回 {'はい' if not old else 'いいえ'}")
    if real or (errors and len(errors) == len(PAGES)):
        send(changes)
    # 全部読めなかったときは失敗にして、週の報告の「止まった自動実行」に出す
    return 1 if len(errors) == len(PAGES) else 0


if __name__ == "__main__":
    sys.exit(main())
