"""分野の講座の章（chNN.json）と目次（course.json）の形を確かめる。docs/field-courses.md の決まり。

使い方：python scripts/fields_check.py <course.json か chNN.json> ...
"""
import json
import re
import sys

BAD = ["非公式", "公認", "監修", "合格できます", "必ず合格", "転職できます"]


def colon_errs(d):
    """全角のコロン「：」を使わない（2026-12-15 佐藤さんの決定。「見出し語：説明」は AI が書いたと思われる）。
    出典（sources）と、「」でくくった引用の中は数えない"""
    text = re.sub(r"「[^「」]*」", "", json.dumps(d, ensure_ascii=False))
    hits = re.findall(r".{0,12}：.{0,8}", text)
    return [f"全角のコロン「：」が {len(hits)} か所（文にするか、項目は改行して書く）。例：" + " / ".join(hits[:3])] if hits else []


def check_q(q, where, errs):
    cs = q.get("choices") or []
    if not q.get("q") or not q.get("id"):
        errs.append(f"{where}: q か id が無い")
    if q.get("kind") in (None, "single"):
        if len(cs) != 4:
            errs.append(f"{where}: 選択肢が4つでない（{len(cs)}）")
        if sum(1 for c in cs if c.get("ok")) != 1:
            errs.append(f"{where}: 正解が1つでない")
    for c in cs:
        if not c.get("t") or not c.get("why"):
            errs.append(f"{where}: 選択肢に t か why が無い")


def check_chapter(d, path):
    errs = []
    for k in ("id", "no", "title", "skill", "storageKey", "steps", "test", "sources"):
        if k not in d:
            errs.append(f"{k} が無い")
    ids = set()
    nsrc = len(d.get("sources") or [])
    for i, s in enumerate(d.get("sources") or [], 1):
        if not s.get("t") or not str(s.get("url", "")).startswith("http") or not s.get("checked"):
            errs.append(f"出典[{i}]に t・url・checked が無い")
    text = json.dumps(d, ensure_ascii=False)
    for n in re.findall(r'class=\\"src\\">\[(\d+)\]', text):
        if not 1 <= int(n) <= nsrc:
            errs.append(f"出典の番号 [{n}] が sources（{nsrc}件）に無い")
    for w in ("{S(", "${", "undefined", "TODO"):
        if w in text:
            errs.append(f"書きかけの文字「{w}」が残っている")
    for w in BAD:
        if w in text:
            errs.append(f"使わない言葉「{w}」")
    errs += colon_errs({k: v for k, v in d.items() if k != "sources"})
    for st in d.get("steps", []):
        if st["id"] in ids:
            errs.append(f"ステップの id が重なる {st['id']}")
        ids.add(st["id"])
        if st.get("kind") == "tf":
            for t in st.get("tf", []):
                if not isinstance(t.get("a"), bool) or not t.get("s") or not t.get("why"):
                    errs.append(f"tf の形が違う：{t}")
        elif st.get("kind") == "test":
            pass
        else:
            if not st.get("body") or not st.get("title"):
                errs.append(f"{st['id']}: body か title が無い")
            for q in st.get("checks", []):
                check_q(q, f"{st['id']}/{q.get('id')}", errs)
                if q["id"] in ids:
                    errs.append(f"問題の id が重なる {q['id']}")
                ids.add(q["id"])
    if not any(s.get("kind") == "test" for s in d.get("steps", [])):
        errs.append("章末テストのステップ（kind: test）が無い")
    for q in d.get("test", []):
        check_q(q, f"test/{q.get('id')}", errs)
        if q["id"] in ids:
            errs.append(f"問題の id が重なる {q['id']}")
        ids.add(q["id"])
    for g in d.get("glossary", []):
        if g.get("step") and g["step"] not in ids:
            errs.append(f"用語 {g.get('term')} の step {g['step']} が無い")
    return errs


def check_course(d, path):
    errs = colon_errs(d)
    for k in ("id", "field", "title", "card", "lead", "who", "goals", "chapters"):
        if not d.get(k):
            errs.append(f"{k} が無い")
    if d.get("field") not in ("eo", "gnss", "com", "wx", "cross"):
        errs.append("field は eo・gnss・com・wx・cross（分野をまたぐ。衛星開発の基礎講座・データセンター衛星の基礎講座・宇宙輸送の講座など）のどれか")
    for c in d.get("chapters", []):
        if not c.get("id") or not c.get("title") or not c.get("sections"):
            errs.append(f"章 {c} に id・title・sections が無い")
    return errs


def main(paths):
    bad = 0
    for p in paths:
        d = json.load(open(p, encoding="utf-8"))
        errs = check_course(d, p) if p.endswith("course.json") else check_chapter(d, p)
        print(("NG " if errs else "OK ") + p)
        for e in errs:
            print("   -", e)
        bad += bool(errs)
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main(sys.argv[1:])
