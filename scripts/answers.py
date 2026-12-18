"""みんなの疑問（answers/、answers/<slug>/）。2026-12-18 佐藤さん「自動化したい。私は稼働したくない」。

X で困っている人が書いた疑問や、検索されている言葉に、このサイトのページで答える。他人の投稿への自動の返信は
X のルールで禁止なので、答えを自社のページ（と自社の投稿）に置き、検索や AI で探している人に見つけてもらう。
- 中身は data/answers.json（{slug, q, keywords, short, a, sources, next, from, updated}）
- 足すのは非公開のリポジトリの定期実行（ops/answers/README.md）。事実は無料の教材と一次資料にあるものだけ
- 構造化データは QAPage（1ページ1問）
"""

import json
import re
from pathlib import Path


def items(root):
    f = Path(root) / "data" / "answers.json"
    return json.loads(f.read_text(encoding="utf-8"))["items"] if f.exists() else []


CSS = ('<style>.ans{padding:24px 20px 60px}.ans h2{font-size:20px;margin:30px 0 8px}.ans p,.ans li{line-height:1.9}'
       '.ans-short{background:#f3f7fb;border-left:4px solid #1f5f99;padding:12px 16px;border-radius:6px;font-size:17px}'
       '.ans-next{background:#fbf6ea;border-radius:12px;padding:6px 18px 16px;margin-top:30px}.ans-next ul{padding-left:1.1em}'
       '.ans-src{font-size:14px;color:var(--muted,#5b6b7c)}.ans-list{list-style:none;padding:0;display:grid;gap:12px}'
       '.ans-list a{display:block;border:1px solid #dfe5ec;border-radius:12px;padding:14px 16px;text-decoration:none}'
       '.ans-list b{display:block;font-size:17px;margin-bottom:4px}.ans-list span{color:var(--muted,#5b6b7c);font-size:14px}</style>\n')


def build(b):
    xs = items(b.ROOT)
    if not xs:
        return
    esc = b.esc
    for x in xs:
        path = f"answers/{x['slug']}/index.html"
        r = b.rel(path)
        nxt = "".join(f'<li><a href="{r}{esc(n["href"])}">{esc(n["label"])}</a></li>' for n in x.get("next", []))
        src = "".join(f'<li><a href="{esc(s["url"])}" target="_blank" rel="noopener">{esc(s["t"])}</a></li>' for s in x.get("sources", []))
        others = "".join(f'<li><a href="{r}answers/{esc(o["slug"])}/">{esc(o["q"])}</a></li>' for o in xs if o is not x)[:4000]
        body = b.pagehead(x["q"], "", ((r, "トップ"), (r + "answers/", "みんなの疑問"), ("", "この疑問")), "みんなの疑問") + f"""<div class="narrow ans">
<p class="ans-short">{esc(x["short"])}</p>
{x["a"]}
<div class="ans-next"><h2>次の一歩</h2><ul>{nxt}</ul></div>
{f'<h2>出典</h2><ul class="ans-src">{src}</ul>' if src else ''}
<p class="ans-src">最終更新　{esc(x["updated"])}。誤りに気づいたら<a href="{r}feedback/?from=answers-{esc(x["slug"])}">ご意見の受け口</a>へ（名前もメールも要りません）。</p>
{f'<h2>ほかの疑問</h2><ul>{others}</ul>' if others else ''}
</div>"""
        ld = {"@context": "https://schema.org", "@type": "QAPage", "mainEntity": {
            "@type": "Question", "name": x["q"], "answerCount": 1, "dateCreated": x["updated"],
            "acceptedAnswer": {"@type": "Answer", "text": re.sub(r"<[^>]+>", "", x["short"] + x["a"]), "dateCreated": x["updated"]}}}
        head = CSS + '<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False).replace("</", "<\\/") + "</script>\n"
        b.pub_page(path, x["q"], x["short"][:120], body, "", extra_head=head)
    path = "answers/index.html"
    r = b.rel(path)
    lis = "".join(f'<li><a href="{r}answers/{esc(x["slug"])}/"><b>{esc(x["q"])}</b><span>{esc(x["short"])}</span></a></li>'
                  for x in sorted(xs, key=lambda x: x["updated"], reverse=True))
    body = b.pagehead("みんなの疑問", "衛星データを仕事で使い始めた人や、ひとりで学んでいる人が、実際につまずいている疑問に答えています。",
                      ((r, "トップ"), ("", "みんなの疑問")), "Q&amp;A") + f"""<div class="narrow ans"><ul class="ans-list">{lis}</ul>
<p>ここに無い疑問は、<a href="{r}ai/">サットAIに聞く</a>とその場で出典つきで答えます。講座や料金のことは<a href="{r}faq/">よくある質問</a>へ。</p></div>"""
    b.pub_page(path, "みんなの疑問　衛星データの入手・使い方・独学の順番", "衛星データはどこで手に入るか、Sentinel-2 の使い方、リモートセンシングの独学の順番など、衛星データを使い始めた人がつまずく疑問に答えます。", body, "", extra_head=CSS)
