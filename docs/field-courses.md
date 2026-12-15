# 分野の講座（観測・測位・通信・気象）の書き方

2026-12-15 に作った7講座（地球観測の基礎、衛星測位の基礎、測位ビジネス活用、衛星通信の基礎、衛星通信ビジネス活用、気象衛星の基礎、気象データ活用）の決まり。
ページは `scripts/fields.py` が作る（`courses/<id>/` 紹介、`learn/<id>/` 学習画面。画面は検定対策講座と同じ `learn/engine.js`）。

## 置き場所

| 何 | どこ |
|---|---|
| 講座の紹介と目次 | このリポジトリ `course/fields/<id>/course.json` |
| 第1章（無料） | このリポジトリ `course/fields/<id>/ch01.json` |
| 第2章から（会員） | 非公開の spacify-jp/sdb-course-private の `course/fields/<id>/chNN.json`。`scripts/upload.py` が Supabase の `course_files` に name=`<id>-chNN`、course=`sdb` で載せる（会員の判定は全講座見放題の `is_member_of('sdb')`） |

会員の章の原稿は、このリポジトリに置かない。確かめは `python scripts/fields_check.py <章の json>...`。

## course.json

```json
{
 "id": "gnss-basic", "field": "gnss",
 "title": "衛星測位（GNSS・みちびき）の基礎講座",
 "card": "講座一覧のカードに出す1文（60字くらい）",
 "lead": "紹介ページと学習画面の最初に出す2〜3文",
 "who": ["こんな方に（3つ。読者の困りごとの側の言い方で）"],
 "goals": ["学ぶと、できること（3〜4つ）"],
 "chapters": [{"id": "ch01", "no": 1, "title": "…", "sections": ["ステップの題名", "…"], "time": "約40分"}]
}
```

## 章（chNN.json）

検定対策講座・ビジネス活用講座の章と同じ形。`SDB.registerChapter()` にそのまま渡す。

```json
{
 "id": "ch01", "no": 1, "title": "章の題名",
 "skill": "この章を終えると〜できる（1文）",
 "storageKey": "sdb-field-<id>-ch01-v1",
 "meta": {"rev": 1, "drafted": "2026-12-15", "factChecked": "2026-12-15"},
 "steps": [
  {"id": "s1", "title": "…", "min": 5, "fig": null, "lead": "要点の1〜2文", "body": "<p>…<span class=\"src\">[1]</span></p>",
   "checks": [{"id": "ch01-s1-1", "subject": 1, "keywords": [], "level": 1, "tag": "易", "q": "…",
               "choices": [{"t": "…", "why": "…"}, {"t": "…", "why": "…", "ok": true}, {"t": "…", "why": "…"}, {"t": "…", "why": "…"}]}]},
  {"id": "x1", "title": "例題：…", "min": 8, "fig": null, "lead": "…", "body": "…", "checks": [...], "after": "<h3>自分の言葉で説明してください</h3><p>…</p><details><summary>答えの例</summary><p>…</p></details>"},
  {"id": "tf", "title": "よくある誤解を見抜く", "min": 3, "kind": "tf", "lead": "○か✕で答えてください。", "tf": [{"s": "…", "a": true, "why": "…"}]},
  {"id": "test", "title": "章末テスト（8問）", "min": 12, "kind": "test"}
 ],
 "test": [ {"id": "ch01-t01", ...checks と同じ形 } ],
 "sources": [{"t": "機関名「資料名」（年）", "url": "https://…", "checked": "2026-12-15"}],
 "glossary": [{"term": "…", "summary": "…", "step": "s1"}],
 "sns": []
}
```

- 1章 = 説明のステップ4つ（s1〜s4。1つ5分ほど）＋例題か比べる演習1つ（x1）＋よくある誤解（tf、4問）＋章末テスト（8問）
- 選択肢は4つ、正解は1つ（`ok: true`）。正解の位置は問題ごとに散らす。どの選択肢にも `why`
- 本文の事実・数字・制度・衛星の名前には、出典の番号 `<span class="src">[n]</span>` を付ける（n は sources の何番目か、1から）。出典は一次資料（内閣府・総務省・気象庁・国土交通省・JAXA・ESA・NASA・NOAA・ITU・EUSPA など）を開いて確かめたものだけ。確かめられない数字は書かない
- 問題の場面・社名は架空。実在の会社のサービスの名前を出すときは、例として出典つきで、勧めない（中立）

## 書き方（サイトの決まり）

- やさしい日本語、です・ます。1文を短く。専門の言葉は初めて出すときに説明する（前に出た言葉だけで説明する）
- 教材の8原則：練習問題中心、事例は2つ並べて比べる、「説明してください」と問う（x1 の after）、用語は段階的に、できないことを明示（よくある誤解とセット）、活用の場面と費用感から入る、スキルの対応表（ビジネス活用の講座）、1ステップ10〜15分以内
- 「合格できる」「導入すれば必ず」などの約束はしない。費用は幅と、何で変わるかを書く（出典が無ければ具体の金額は書かない）
- 「非公式」「運営団体とは関係ありません」と書かない。公式・公認・監修と読める書き方もしない
