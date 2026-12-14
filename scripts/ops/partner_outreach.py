"""紹介パートナー（アフィリエイト）の提案の下書きを、候補の一覧から1人ずつ作る（2026-12-14）。

使い方：python scripts/ops/partner_outreach.py <候補の一覧.xlsx> <書き出すフォルダ>
  候補の一覧は「候補一覧」のシート（No・分類・相性・媒体・名前・ID・URL・規模・発信の内容・相性の理由・届く場面・ほかの媒体・メモ）。
  同じ人の X・note・YouTube はまとめて1人にし、送り先は X の DM → note → YouTube の順に選ぶ。
書き出すもの：outreach.xlsx（1人1行。送る前の確認と、送った印を付ける欄つき）と outreach.md（読みやすい一覧）。

決まり：
- 送るのは佐藤さんが1人ずつ確かめてから。この台本は何も送らない
- Off-Nadir Lab とその運営者は、佐藤さんの判断で永久に対象外（名前・URL に含まれていたら外す）
- 約束（合格・転職・収入）はしない。投稿に「PR」の表示が要ることを最初から書く
- 数字は決まりのとおり（はじめの3か月50%、そのあと15%、フォロワーは初回10%引き）。率を変えたら AFF も直す
"""
import re
import sys
from pathlib import Path

import openpyxl

AFF = {"intro": 50, "intro_months": 3, "rate": 15, "discount": 10}
LINK = "https://satellite-to-decision.com/partner/?from=partner-dm"
EXCLUDE = re.compile(r"off.?nadir", re.I)
SCENE = {
    "1": "衛星データのことを社内で聞ける人がいない方",
    "2": "会社の研修がなく、ひとりで学ぶしかない方（宇宙業界への転職を考える方を含む）",
    "3": "学んだことを名刺や履歴書に書いて伝えたい方",
    "4": "担当する業界の衛星データの活用事例を探している方",
}
ORDER = {"X": 0, "note": 1, "YouTube": 2}
HOW = {"X": "X の DM", "note": "note の「クリエイターへのお問い合わせ」", "YouTube": "YouTube の概要欄にある連絡先（メールなど）"}


def ids_of(row):
    own = str(row["ID"] or "").lstrip("@").lower()
    out = {own} if own else set()
    for m in re.finditer(r"(?:X|note|YouTube)\s*[:：]\s*@?([A-Za-z0-9_.-]+)", str(row["ほかの媒体"] or "")):
        out.add(m.group(1).lower())
    return out


def people(rows):
    groups = []
    for r in rows:
        ids = ids_of(r)
        hit = [g for g in groups if g["ids"] & ids or g["name"] == r["名前"]]
        g = hit[0] if hit else {"ids": set(), "rows": [], "name": r["名前"]}
        for o in hit[1:]:
            g["ids"] |= o["ids"]; g["rows"] += o["rows"]; groups.remove(o)
        if not hit:
            groups.append(g)
        g["ids"] |= ids; g["rows"].append(r)
    return groups


def clean_name(n):
    # 「宇宙キャリアラジオ｜三浦公裕」「齊田興哉（元JAXA・工学博士）」→ 呼びかけに使う短い名前
    n = str(n or "").split("｜")[-1].split("|")[-1]
    n = re.sub(r"[（(].*?[）)]", "", n)
    n = re.sub(r"[【\[].*?[】\]]", "", n)
    n = re.sub(r"[-－].*?[-－]$", "", n)
    n = n.split("@")[0]
    return n.strip() or str(n)


def draft(g):
    rows = sorted(g["rows"], key=lambda r: ORDER.get(r["媒体"], 9))
    main = rows[0]
    best = min(rows, key=lambda r: "ABC".find(str(r["相性"] or "C")))
    name = clean_name(min((r["名前"] for r in rows), key=lambda n: len(clean_name(n))))
    content = str(best["発信の内容"] or "").rstrip("。")
    scenes = [s for s in re.findall(r"[1-4]", str(best["届く場面（1〜4）"] or ""))]
    reader = SCENE.get(scenes[0] if scenes else "1")
    short = (f"{name}さん、はじめまして。衛星データの講座サイト「Satellite to Decision」を運営している、Spacify合同会社の佐藤伸太郎です。"
             f"「{content}」の発信を拝見し、私たちの講座の読者（{reader}）にも届く内容だと感じてご連絡しました。\n\n"
             f"このたび、講座を紹介していただく「紹介パートナー」を始めました。{name}さんの紹介のリンクから講座などが購入されると、"
             f"はじめの{AFF['intro_months']}か月はお支払い額の{AFF['intro']}%、そのあとは{AFF['rate']}%を、会員が続くかぎり毎月お送りします（Stripe で自動送金）。"
             f"読者の方は初回が{AFF['discount']}%引きになります。\n\n"
             f"申し込みはウェブで数分、その場でリンクが発行されます。紹介の投稿には「PR」の表示をお願いしています。\n"
             f"くわしくはこちらです：{LINK}\n\n"
             f"ご興味がなければ、このメッセージは読み流していただいてかまいません。")
    long = (f"件名：衛星データの講座の「紹介パートナー」のご案内（Satellite to Decision）\n\n{name}様\n\n"
            f"はじめまして。衛星データの講座サイト「Satellite to Decision」（https://satellite-to-decision.com/）を運営している、Spacify合同会社の佐藤伸太郎と申します。\n\n"
            f"{name}様の「{content}」の発信を拝見しました。私たちの講座は、{reader}に向けて、衛星データのビジネスでの使い方を練習問題中心で学べるようにしたものです"
            f"（サテライトデータビジネス検定の対策講座と、当社独自の講座があります）。{name}様の読者の方にも役に立つ内容だと考え、ご連絡しました。\n\n"
            f"このたび、講座を紹介していただく「紹介パートナー（アフィリエイト）」を始めました。\n"
            f"・報酬：紹介のリンクかコードから購入された方のお支払い額の、はじめの{AFF['intro_months']}か月は{AFF['intro']}%、そのあとは{AFF['rate']}%（会員が続くかぎり毎月）\n"
            f"・受け取り：Stripe で口座を登録すると、自動で送金されます（請求書は要りません）\n"
            f"・読者の方への特典：初回のお支払いが{AFF['discount']}%引き\n"
            f"・申し込み：ウェブで数分。その場で紹介のリンクとコードが発行されます\n\n"
            f"紹介の投稿には「PR」などの表示をお願いしています。また、合格や転職などの結果を約束する紹介はご遠慮いただいています。\n"
            f"くわしい決まりと申し込みは、こちらのページにまとめています。\n{LINK}\n\n"
            f"ご興味がなければ、このご連絡は読み流していただいてかまいません。ご質問があれば、このメッセージへの返信でお気軽にお知らせください。\n\n"
            f"Spacify合同会社（Satellite to Decision）\n佐藤伸太郎")
    return {
        "相性": best["相性"], "分類": best["分類"], "名前": name,
        "送り先": HOW.get(main["媒体"], main["媒体"]), "送り先のURL": main["URL"],
        "ほかの媒体": " / ".join(f"{r['媒体']}: {r['URL']}" for r in rows[1:]),
        "規模": max((r["規模（フォロワー・登録者）"] or 0) for r in rows),
        "メモ": " / ".join(str(r["メモ"]) for r in rows if r["メモ"]),
        "短い文（DM）": short, "長い文（メール・問い合わせ欄）": long,
    }


def main(src, out):
    ws = openpyxl.load_workbook(src)["候補一覧"]
    head = [c.value for c in ws[1]]
    rows = [dict(zip(head, r)) for r in ws.iter_rows(min_row=2, values_only=True) if r[0] is not None]
    rows = [r for r in rows if not EXCLUDE.search(" ".join(str(v) for v in r.values()))]
    ds = [draft(g) for g in people(rows)]
    ds.sort(key=lambda d: ("ABC".find(str(d["相性"] or "C")), -int(d["規模"] or 0)))
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    wb = openpyxl.Workbook(); sh = wb.active; sh.title = "提案の下書き"
    cols = ["No", "相性", "分類", "名前", "送り先", "送り先のURL", "ほかの媒体", "規模", "メモ", "短い文（DM）", "長い文（メール・問い合わせ欄）", "佐藤さんの確認（OK／直す／送らない）", "送った日", "返事"]
    sh.append(cols)
    for i, d in enumerate(ds, 1):
        sh.append([i] + [d.get(c, "") for c in cols[1:11]] + ["", "", ""])
    widths = [5, 5, 12, 20, 22, 34, 30, 9, 24, 70, 80, 16, 10, 20]
    for i, w in enumerate(widths):
        sh.column_dimensions[openpyxl.utils.get_column_letter(i + 1)].width = w
    for row in sh.iter_rows(min_row=2):
        for c in row:
            c.alignment = openpyxl.styles.Alignment(wrap_text=True, vertical="top")
    sh.freeze_panes = "E2"
    wb.save(out / "outreach.xlsx")
    md = ["# 紹介パートナーの提案の下書き", "", f"{len(ds)}人（同じ人の X・note・YouTube は1人にまとめた。相性 A → B → C、規模の大きい順）。送る前に1人ずつ確かめてください。", ""]
    for i, d in enumerate(ds, 1):
        md += [f"## {i}. {d['名前']}（相性 {d['相性']}・{d['分類']}）", "", f"- 送り先：{d['送り先']} {d['送り先のURL']}"]
        if d["ほかの媒体"]:
            md.append(f"- ほかの媒体：{d['ほかの媒体']}")
        if d["メモ"]:
            md.append(f"- メモ：{d['メモ']}")
        md += ["", "**短い文（DM）**", "", d["短い文（DM）"], "", "<details><summary>長い文（メール・問い合わせ欄）</summary>", "", d["長い文（メール・問い合わせ欄）"], "", "</details>", ""]
    (out / "outreach.md").write_text("\n".join(md), encoding="utf-8")
    print(f"{len(rows)}行 → {len(ds)}人の下書きを {out} に書きました")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
