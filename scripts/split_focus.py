"""貼り付けられた1ファイル版の講座（集中デザイン版）を、サイトで使う形に分ける。最初の1回だけ使う。

使い方：python scripts/split_focus.py <講座の1ファイル版.html>

できるもの
  course/course.js           講座の目次（COURSE）
  course/glossary.js         用語集と10問力試し（GLOSSARY、QUIZ）
  course/figdata.js          図（FIGDATA）
  course/chapters/chNN.js    章のデータ（SDB.registerChapter）
  course/mock/mockN.js       模擬試験（SDB.registerMock）
  learn/app.css              学習画面の見た目
  learn/focus.js             学習の記録（連続日数・今日の目標）
  learn/engine.js            学習画面の表示エンジン
分けたあとは、これらのファイルを直接直す。
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# 公開するファイルに残さない、作り手向けのメモの行
INTERNAL = re.compile(r"^\s*//.*(佐藤|過去問|参考書|本の要点|business/|internal|非公開|A-\d|_template|CHAPTER-GUIDE|監修用|review/expand).*\n", re.M)


def blocks(text):
    """<script> と <style> の中身を順に取り出す。"""
    out = []
    for m in re.finditer(r"<(script|style)>\n?(.*?)</\1>", text, re.S):
        out.append((m.group(1), m.group(2)))
    return out


def clean(js):
    return INTERNAL.sub("", js).strip() + "\n"


def main(src):
    text = Path(src).read_text(encoding="utf-8")
    parts = blocks(text)
    css = [b for k, b in parts if k == "style"][0]
    scripts = [b for k, b in parts if k == "script"]

    course = ROOT / "course"
    (course / "chapters").mkdir(parents=True, exist_ok=True)
    (course / "mock").mkdir(parents=True, exist_ok=True)
    learn = ROOT / "learn"
    learn.mkdir(exist_ok=True)

    for js in scripts:
        head = js.lstrip()[:400]
        if "window.COURSE" in head:
            (course / "course.js").write_text(clean(js), encoding="utf-8")
        elif "window.PAGES" in js[:3000]:
            continue  # 注意書きなどは、サイトの固定ページ（about、privacy）に移した
        elif "window.GLOSSARY" in head:
            (course / "glossary.js").write_text(clean(js), encoding="utf-8")
        elif "window.FOCUS" in js and "sdb-focus-v1" in js:
            (learn / "focus.js").write_text(clean(js), encoding="utf-8")
        elif "window.SDB = " in js:
            (learn / "engine.js").write_text(clean(js), encoding="utf-8")
        elif js.lstrip().startswith("window.FIGDATA"):
            (course / "figdata.js").write_text(js.strip() + "\n", encoding="utf-8")
        elif "SDB.registerChapter" in js:
            cid = re.search(r'id:\s*"(ch\d+)"', js).group(1)
            (course / "chapters" / f"{cid}.js").write_text(clean(js), encoding="utf-8")
        elif "SDB.registerMock" in js:
            mid = re.search(r'id:\s*"(mock\d+)"', js).group(1)
            (course / "mock" / f"{mid}.js").write_text(clean(js), encoding="utf-8")
        else:
            print("使わなかったブロック:", head[:80].replace("\n", " "))
    (learn / "app.css").write_text(css.strip() + "\n", encoding="utf-8")
    print("分けました:", sorted(str(p.relative_to(ROOT)) for p in list(course.rglob("*.js")) + list(learn.glob("*"))))


if __name__ == "__main__":
    main(sys.argv[1])
