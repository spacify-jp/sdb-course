"""サットSPACE（事業と事業、人と人が出会う交流の場。2026-12-17 佐藤さんの依頼）。

- space/（説明。だれでも読める）と space/app/（使う画面。ログインした会員プランの人。assets/space.js・space.css）
- 4つの区分（宇宙事業者・非宇宙事業者・宇宙人材・非宇宙人材）と、ラベル（立場・事業領域・求めていること・提供できること）は
  data/space.json。運営が用意した選択肢から選ぶ（自由入力にしない）。id は一度使ったら変えない
- 流れは 登録 → さがす（区分とラベルの掛け合わせ）→ つながりの申請 → 承認されたらメッセージ。いきなりメッセージは送れない
- 表と関数は supabase/space.sql。上限（申請の数・組み合わせの数・見た人）の正本は space_settings。data/space.json の plans の文と合わせて直す
- 「求職中」「採用中」は入れない（入れるなら職業安定法の特定募集情報等提供事業の届出を先に。求職者からは料金を取らない）
- 検索の並びは機械的な順（ログイン・登録・更新）だけ。運営が選んで上に出さない
- 出会い系に見えないよう、年齢・性別・写真は聞かない。カードの中心は会社・立場・求めていること
"""
import html
import json

E = html.escape


def load(root):
    return json.loads((root / "data" / "space.json").read_text(encoding="utf-8"))


def _groups(c):
    return '<div class="spl-groups">' + "".join(
        f'<div class="spl-g g-{E(g["id"])}"><b>{E(g["name"])}</b><p>{E(g["d"])}</p></div>' for g in c["groups"]) + "</div>"


def _flow(c):
    return '<ol class="spl-flow">' + "".join(
        f'<li><span>{i + 1}</span><div><h3>{E(h)}</h3><p>{E(d)}</p></div></li>' for i, (h, d) in enumerate(c["flow"])) + "</ol>"


def _axes(c):
    return '<div class="spl-axes">' + "".join(
        f'<div><h3>{E(a["name"])}</h3><p>' + "".join(f'<span class="sp-lb a-{E(a["id"])}">{E(l["name"])}</span>' for l in a["labels"] if not l.get("hidden")) + "</p></div>"
        for a in c["axes"]) + "</div>"


def _plans(c):
    p = c["plans"]
    head = "".join(f"<th>{E(h)}</th>" for h in p["head"])
    rows = "".join("<tr>" + f"<th>{E(r[0])}</th>" + "".join(f"<td>{E(x)}</td>" for x in r[1:]) + "</tr>" for r in p["rows"])
    return f'<div class="spl-tbl"><table class="plan-terms"><thead><tr>{head}</tr></thead><tbody>{rows}</tbody></table></div><p class="sp-fine">{E(p["note"])}</p>'


def build(b):
    c = load(b.ROOT)
    # 説明のページ
    path = "space/index.html"
    r = b.rel(path)
    ex = [("宇宙事業者", "衛星データ解析", "受注したい"), ("非宇宙事業者", "農業", "協業相手を探している"), ("非宇宙人材", "建設", "情報交換したい")]
    body = b.ab_hero(r, "SATT SPACE", f'{E(c["name"])}<br><span class="spl-copy">{E(c["copy"])}</span>', E(c["lead"]),
                     extra=f'<p class="spl-cta"><a class="btn gold big" href="{r}space/app/">{E(c["name"])}を始める</a></p>') + f"""
<div class="narrow spl" style="padding-top:30px;padding-bottom:60px">
<h2>出会う4つの区分</h2>
<p>宇宙の中と外、事業と人。4つの区分のあいだで、お互いを探せます。</p>
{_groups(c)}
<h2>使い方</h2>
{_flow(c)}
<h2>ラベルを掛け合わせてさがす</h2>
<p>区分のほかに、4種類のラベルを選んでおきます。「だれが」「何をしていて」「何を求めているか」を組み合わせて、相手を絞り込めます。</p>
<ul class="spl-ex">{"".join(f'<li><span class="sp-lb">{E(a)}</span>×<span class="sp-lb">{E(b_)}</span>×<span class="sp-lb a-seek seek">{E(s)}</span></li>' for a, b_, s in ex)}</ul>
{_axes(c)}
<p class="sp-fine">ラベルは運営が用意した中から選びます。足してほしいラベルは<a href="{r}contact/?kind=other">お問い合わせ</a>からお知らせください。まとめて足していきます。</p>
<h2>使えるプラン</h2>
{_plans(c)}
<h2 id="rules">決まり</h2>
<ul class="spl-rules">{"".join(f"<li>{E(x)}</li>" for x in c["rules"])}</ul>
<p>決まりの全文は<a href="{r}terms/#space">利用規約 第14条の10</a>です。</p>
<p class="spl-cta"><a class="btn gold big" href="{r}space/app/">{E(c["name"])}を始める</a></p>
</div>"""
    b.pub_page(path, f'{c["name"]}　宇宙と非宇宙の事業者・人材が出会う場所',
               "宇宙事業者・非宇宙事業者・宇宙人材・非宇宙人材が、立場・事業領域・求めていること・提供できることのラベルでお互いを探し、つながりの申請と承認のあとでメッセージをやりとりする交流の場です。",
               body, "", extra_head=f'<link rel="stylesheet" href="{r}assets/space.css">\n')

    # 使う画面
    path = "space/app/index.html"
    r = b.rel(path)
    spec = {k: c[k] for k in ("groups", "axes", "sorts")}
    body = f"""<div class="sp-head"><div class="wrap"><a href="{r}space/" class="sp-brand">{E(c["name"])}</a><span>{E(c["copy"])}</span></div></div>
<div class="wrap sp-wrap"><div id="sp-app"><p class="sp-fine">読み込んでいます…</p></div>
<noscript><p>この画面は JavaScript を使います。</p></noscript></div>
<script>window.SPACE = {json.dumps(spec, ensure_ascii=False)};</script>"""
    b.pub_page(path, f'{c["name"]}（さがす・つながり・メッセージ）', "サットSPACE を使う画面です。", body, "",
               extra_head=f'<meta name="robots" content="noindex">\n<link rel="stylesheet" href="{r}assets/space.css">\n',
               page="space", scripts=("assets/store.js", "assets/sync.js", "assets/space.js"))
