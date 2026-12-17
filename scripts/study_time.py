"""講座の学習の目安（2026-12-16 佐藤さんの依頼）

「何か月で勉強が終わるのか、1日何分勉強して、何日で終わる講座なのかを、各講座のトップページで示して」
「今の人は忙しいから、『忙しい毎日の隙間学習』というコピーを適切な場所に」

時間は手で書かず、講座の目次にある各ステップ・各章の目安の分を足して出す。
- 検定対策講座      course/course.js と outline-paid.json の各ステップの min（章末テストを含む）＋模擬試験の分
- ビジネス活用講座  course/certs/marketer/course.js の各章の time（非公開のリポジトリの certs_marketer.py が各ステップの min を足して書く）
- 解析エンジニア講座 course/certs/analysis/course.js の各回の time
- 分野の講座        course/fields/<id>/course.json の各章の time
- 宇宙業界の仕事入門 scripts/career_intro.py の各ステップの目安の分
章や問題を足せば、数も自動で変わる。
"""
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COPY = "忙しい毎日の隙間学習"
PER_DAY = (15, 30)   # 1日に学ぶ分の例


def _cjs(path):
    t = (ROOT / path).read_text(encoding="utf-8")
    return json.loads(t[t.index("{"):t.rindex("}") + 1])


def _min(s):
    m = re.search(r"約(\d+)分", s or "")
    return int(m.group(1)) if m else 0


def sdb(o):
    """検定対策講座。o は build.py が読んだ講座のデータ（会員の章は目次の控えから）"""
    chs = [c for c in o["chapters"] if c.get("steps")]
    steps = [s for c in chs for s in c["steps"]]
    mock = sum(m.get("minutes", 0) for c in o["chapters"] for m in c.get("mocks", []))
    read = sum(s["min"] for s in steps if s["kind"] != "test")
    n = sum(1 for s in steps if s["kind"] != "test")
    return {"total": sum(s["min"] for s in steps) + mock, "steps": n, "per_step": round(read / n) if n else 5,
            "unit": "ステップ", "what": "本文と理解チェック、章末テスト、模擬試験2回"}


def certs_course(cid):
    c = _cjs(f"course/certs/{cid}/course.js")
    chs = c["chapters"]
    total = sum(_min(ch.get("time")) for ch in chs)
    if not total:
        return None
    n = sum(len(ch.get("sections", [])) for ch in chs)
    what = {"marketer": "本文と例題、実務演習、章末テスト、第12章の総合演習",
            "analysis": "解説と、Google Colab でコードを書く演習、小テスト"}.get(cid, "本文と演習")
    v = {"total": total, "steps": n, "per_step": round(total / n) if n else 10, "unit": "節", "what": what}
    if cid == "analysis":
        # コードの演習はパソコンで（用意するもの「スマホでは演習が難しい」）。すき間に何ができるかを分けて書く
        v["lead"] = (f"1節は約{v['per_step']}分。解説と小テストは、通勤の電車や昼休みのすき間にスマホで読めます。"
                     "Google Colab でコードを書く演習は、パソコンを開ける日にまとめて進めます。次に開くと続きから始まります。")
    return v


def field_course(c):
    """分野の講座。c は fields.load() の1講座"""
    chs = c["chapters"]
    total = sum(_min(ch.get("time")) for ch in chs)
    n = sum(len(ch.get("sections", [])) for ch in chs)
    return {"total": total, "steps": n, "per_step": round(total / n) if n else 6,
            "unit": "ステップ", "what": "本文と例題、よくある誤解の○✕、章末テスト"}


def career(steps):
    """宇宙業界の仕事入門。steps は career_intro.STEPS"""
    total = sum(s[2] for s in steps)
    return {"total": total, "steps": len(steps), "per_step": round(total / len(steps)),
            "unit": "ステップ", "what": "本文と練習問題、自分の言葉で説明する問い"}


def days(total, per_day):
    return math.ceil(total / per_day)


def span(d):
    """日数を、週か月のことばにする（10日までは書かない、24日までは週、それより長いと月。月は半月きざみ）"""
    if d <= 10:
        return ""
    if d <= 24:
        return f"約{round(d / 7)}週間"
    h = max(1, round(d / 15) / 2)   # 0.5 か月きざみ
    whole = int(h)
    return f"約{whole}か月半" if h - whole else f"約{whole}か月"


def hours(total):
    return f"約{round(total / 60)}時間" if total >= 60 else f"約{total}分"


def short(v, per_day=PER_DAY[0]):
    """講座のカードに添える1行（例「1日15分で約62日（約2か月）」）"""
    d = days(v["total"], per_day)
    sp = span(d)
    return f"1日{per_day}分で約{d}日" + (f"（{sp}）" if sp else "")


def panel(v, esc, note=""):
    """講座のトップに出す「学習の目安」の囲み"""
    rows = []
    for p in PER_DAY:
        d = days(v["total"], p)
        sp = span(d)
        rows.append(f'<li><span class="sp-day">1日<b>{p}</b>分なら</span><span class="sp-len">約<b>{d}</b>日'
                    f'{f"<small>（{sp}）</small>" if sp else ""}</span></li>')
    head_d = days(v["total"], PER_DAY[0])
    head_sp = span(head_d) or f"約{head_d}日"
    lead = v.get("lead") or f'1{v["unit"]}は約{v["per_step"]}分。通勤の電車や昼休みのすき間に1つずつ進められ、次に開くと続きから始まります。'
    return (f'<section class="panel study-pace" aria-label="学習の目安">'
            f'<p class="sp-copy">{COPY}</p>'
            f'<h2 class="sp-h">1日{PER_DAY[0]}分で、{esc(head_sp)}で一通り終わります</h2>'
            f'<p class="sp-lead">{esc(lead)}</p>'
            f'<ul class="sp-rows">{"".join(rows)}</ul>'
            f'<p class="sp-note">全体の目安は{hours(v["total"])}（{esc(v["what"])}。全{v["steps"]}{v["unit"]}）。'
            f'毎日続けた場合の目安で、休む日があればそのぶん延びます。間違えた問題の解き直しの時間は含めていません。{note}</p>'
            f'</section>')
