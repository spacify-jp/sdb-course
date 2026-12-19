"""サイトを _site/ に作る。

    python scripts/build.py                 # content/eisei-kouza を記事の取り込み元にする
    CONTENT_DIR=../eisei-kouza python scripts/build.py

作るもの
- 公開側：トップ、講座一覧、講座紹介、試験情報、特集記事（ニュース・活用事例・市場レポート）、動画、お問い合わせ、このサイトについて、プライバシーポリシー
- 学習側：マイページ、学習フロー、コース、学習レポート、問題復習、用語検索、マイノート、メモ、チャレンジ、お知らせ、操作ガイド、記録と設定
- 学習画面：learn/（講座の本体。貼り付けられた集中デザイン版をもとにしたもの）

特集記事と動画は、旧サイトのリポジトリ（spacify-jp/eisei-kouza）の毎朝の自動タスクが作ったものを取り込む。
"""
import html
import json
import os
import re
import shutil
import subprocess
import sys
from datetime import date
from pathlib import Path

import markdown
import yaml

import certs  # 独自資格のページ（scripts/certs.py）
import career_intro  # 無料の「宇宙業界の仕事入門」（scripts/career_intro.py）
import intl  # 日本語以外の言語のページ（scripts/intl.py。/en/ など）
import market  # 「市場を読む」のトップと業界のページ（scripts/market.py）
import reports  # 業界別レポートと予約・待機リストのページ（scripts/reports.py）
import space  # サットSPACE（事業と人の交流の場）。space/・space/app/（scripts/space.py、assets/space.js、supabase/space.sql、data/space.json）
import rfp  # 衛星データの要件の相談（RFI・RFP）。business/rfp/（scripts/rfp.py、assets/rfp.js、supabase/rfp.sql）
import buildings  # 新しい建物・造成地を調べる（学習用の無料ツール・試作）。lab/buildings/（scripts/buildings.py、assets/buildings.js）
import answers  # みんなの疑問（answers/。scripts/answers.py、data/answers.json。2026-12-18）
import maps  # 月ごとの地図（NO2・海の色。学習用の無料ツール・試作）。lab/no2/・lab/ocean/（scripts/maps.py、assets/maps.js、画像は assets/maps/）
import insar  # 地面の動きを調べる（InSAR の例。学習用の無料ツール・試作）。lab/insar/（scripts/insar.py、assets/insar.js）
import lab  # 植物・焼け跡・水域と雪・土地の使われ方を調べる（学習用の無料ツール・試作）。lab/veg/ など（scripts/lab.py、assets/lab.js）
import flood  # 浸水域を調べる（学習用の無料ツール）。lab/flood/（scripts/flood.py、assets/flood.js）
import usetime  # 衛星データの使いどきカレンダー（articles/calendar/。scripts/usetime.py、data/usage-calendar.json）
import fields  # 分野の講座（観測・測位・通信・気象。scripts/fields.py、course/fields/）
import agencies  # 宇宙機関の新しい動き（agencies/、トップの機関名の帯。scripts/agencies.py、data/agencies.json）
import study_time  # 講座の学習の目安（1日○分で○日。scripts/study_time.py）

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "_site"
CONTENT = Path(os.environ.get("CONTENT_DIR", ROOT / "content" / "eisei-kouza")).resolve()
OLD_SITE = "https://spacify-jp.github.io/eisei-kouza/"
SITE_NAME = "Satellite to Decision"
COURSE_NAME = "サテライトデータビジネス検定 対策講座"
FORM = "https://docs.google.com/forms/d/e/1FAIpQLSdnVnZ8Zyy489Uv9cZFXWKydWljGHd-dhqgPjqQtlrSQVCxIg"
OFFICIAL = "https://sdba-kentei.studio.site/"
# 会社の所在地（data/company.json）。入れると特定商取引法の表示に出る。案内メールの所在地のリンク先（legal/#address）にもなる
COMPANY = json.loads((Path(__file__).resolve().parent.parent / "data" / "company.json").read_text(encoding="utf-8"))


FAQ_TOP = 9   # トップに出す数（data/faq.json の先頭から）。全部は faq/ のページに出す


def faq_items():
    return json.loads((ROOT / "data" / "faq.json").read_text(encoding="utf-8"))["items"]


def faq_html(limit=None):
    """data/faq.json の「よくある質問」。limit を付けると先頭からその数だけ"""
    items = faq_items()[:limit] if limit else faq_items()
    return "\n".join(f"<details><summary>{esc(x['q'])}</summary><p>{x['a'].replace('{official}', OFFICIAL)}</p></details>"
                      for x in items)


def faq_page():
    """faq/：よくある質問の全部。cat（分類）があれば分類ごとに分け、検索エンジン向けの FAQPage の構造化データも付ける"""
    items, groups = faq_items(), {}
    for x in items:
        groups.setdefault(x.get("cat") or "", []).append(x)
    secs = []
    for cat, xs in groups.items():
        h = f'<h2 style="font-size:20px;margin:34px 0 4px">{esc(cat)}</h2>' if cat and len(groups) > 1 else ""
        secs.append(h + '<div class="faq">' + "\n".join(
            f"<details><summary>{esc(x['q'])}</summary><p>{x['a'].replace('{official}', OFFICIAL)}</p></details>" for x in xs) + "</div>")
    ld = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": x["q"], "acceptedAnswer": {"@type": "Answer",
         "text": re.sub(r"<[^>]+>", "", x["a"].replace("{official}", OFFICIAL))}} for x in items]}
    head_ld = '<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False).replace("</", "<\\/") + "</script>"
    path = "faq/index.html"; r = rel(path)
    body = pagehead("よくある質問", "講座・料金・ログイン・試験について、よくいただく質問をまとめています。届いたご質問をもとに、少しずつ足しています。",
                    ((r, "トップ"),), "FAQ") + \
        f'''<div class="narrow" style="padding-top:10px;padding-bottom:60px">{"".join(secs)}
<p style="margin-top:28px">衛星データの入手・使い方・独学の順番など、講座の外の疑問は<a href="{r}answers/">みんなの疑問</a>にまとめています。ここに無いことは、<a href="{r}ai/">サットAIに聞く</a>（出典つきでその場で答えます。無料の登録で3回まで）、<a href="{r}ask/">AI に質問する</a>（無料。根拠を付けて1日以内にメールでお答えします）か、<a href="{r}contact/">お問い合わせ</a>からどうぞ。</p></div>'''
    pub_page(path, "よくある質問", "サテライトデータビジネス検定の対策講座 Satellite to Decision の、よくある質問。未経験・社内に詳しい人がいなくても学べるか、宇宙業界への転職に役立つか、学んだことをどう示すか、料金と試験。", body, "", head_ld)
esc = lambda s: html.escape(str(s), quote=True)


def voices_html():
    """data/voices.json の「合格した人の声」（本人が紹介してよいと選び、点検を通ったものだけ）。無ければ何も出さない"""
    p = ROOT / "data" / "voices.json"
    items = json.loads(p.read_text(encoding="utf-8")).get("items", []) if p.exists() else []
    if not items:
        return ""
    cards = "\n".join(f'<figure class="voice"><blockquote>{esc(v["body"])}</blockquote><figcaption>{esc(v.get("name") or "受講者")}'
                      f'{"（" + esc(v["role"]) + "）" if v.get("role") else ""}</figcaption></figure>' for v in items[:6])
    return (f'<section class="sec"><div class="narrow"><p class="eyebrow">VOICES</p><h2>合格した人の声</h2>'
            f'<div class="voices">{cards}</div><p class="fine" style="margin-top:10px">ご本人の了解を得て載せています。感想は個人のもので、合格を保証するものではありません。</p></div></section>\n')

# ---------------------------------------------------------------- アイコン（線で描く。24×24）
ICONS = {
    "home": '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    "flow": '<rect x="4" y="3" width="7" height="5" rx="1"/><rect x="13" y="16" width="7" height="5" rx="1"/><path d="M7.5 8v4h9v4"/>',
    "book": '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
    "chart": '<path d="M4 20V11M10 20V5M16 20v-6M21 20H3"/>',
    "review": '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/><path d="M9 12l2 2 4-4"/>',
    "search": '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>',
    "diag": '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/>',
    "cards": '<rect x="3" y="7" width="13" height="13" rx="2"/><path d="M8 4h11a2 2 0 0 1 2 2v11"/>',
    "note": '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/>',
    "sticky": '<path d="M4 4h16v10l-6 6H4z"/><path d="M14 20v-6h6"/>',
    "flag": '<path d="M5 21V4M5 4h12l-2.5 4L17 12H5"/>',
    "bell": '<path d="M6 16v-5a6 6 0 1 1 12 0v5l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/>',
    "help": '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 17h.01"/>',
    "list": '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    "quiz": '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    "gear": '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
    "globe": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
    "exam": '<rect x="5" y="4" width="14" height="17" rx="1.5"/><path d="M9 3h6v3H9zM8.5 11h7M8.5 15h5"/>',
    "play": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>',
    "news": '<rect x="3" y="5" width="18" height="15" rx="1.5"/><path d="M7 9h6M7 13h10M7 16h10M15 9h2"/>',
    "chev": '<path d="M6 9l6 6 6-6"/>',
    "menu": '<path d="M4 6h16M4 12h16M4 18h16"/>',
    "trophy": '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9.5 17h5"/>',
    "mail": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6l8.5 7 8.5-7"/>',
    "arrow": '<path d="M5 12h14M13 6l6 6-6 6"/>',
    "user": '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.2-4 4.3-6 8-6s6.8 2 8 6"/>',
}


def ico(name, cls="ico"):
    return f'<svg class="{cls}" viewBox="0 0 24 24" aria-hidden="true">{ICONS[name]}</svg>'


LOGO = ('<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="#12314f"/>'
        '<ellipse cx="20" cy="20" rx="14" ry="6.2" fill="none" stroke="#59a5e0" stroke-width="1.6" transform="rotate(-24 20 20)"/>'
        '<circle cx="20" cy="20" r="5.2" fill="#fff"/><circle cx="32.2" cy="14.4" r="2.8" fill="#e0a21b"/></svg>')

# 帯の飾り：軌道の線と、そこを回る小さな衛星
ORBIT = ('<svg class="orbit" viewBox="0 0 600 600" aria-hidden="true" fill="none">'
         '<g stroke="#59a5e0" stroke-opacity=".55">'
         '<ellipse cx="300" cy="300" rx="280" ry="120" transform="rotate(-18 300 300)" stroke-dasharray="2 7"/>'
         '<ellipse cx="300" cy="300" rx="210" ry="88" transform="rotate(-18 300 300)"/>'
         '<ellipse cx="300" cy="300" rx="140" ry="58" transform="rotate(-18 300 300)" stroke-dasharray="1 5"/></g>'
         '<circle cx="300" cy="300" r="36" fill="#1f5f99" fill-opacity=".35"/>'
         '<circle cx="522" cy="226" r="6" fill="#e0a21b"/><circle cx="118" cy="352" r="3.5" fill="#fff" fill-opacity=".7"/>'
         '<circle cx="410" cy="240" r="2.5" fill="#fff" fill-opacity=".6"/></svg>')


def rel(path):
    """出力するファイルの場所から、サイトのいちばん上までの相対パス。"""
    depth = len(Path(path).parts) - 1
    return "../" * depth if depth else "./"


# アクセス解析（Cloudflare Web Analytics）。Cookie を使わず、個人を追わない。token はページに書いてよい値
CF_BEACON = """<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "3da45bd595054dbea79ada8bd1ef7465"}'></script>\n"""


# 検索エンジン向け（2026-12-12）。サイトの正しいアドレス、Search Console の確認の値（佐藤さんが画面で受け取った content の値を入れる。空なら出さない）
from site_conf import SITE_URL, BASE  # noqa: E402  サイトのアドレスの正本は scripts/site_conf.py
GSC_VERIFY = "a4SV6wyBAg3hw4Fu0qIQ3b7ls80b3n0jLf1ifas1jP0"
SITEMAP_SKIP = ("certificate/", "ask/rate/", "waitlist/", "reports/read/")   # 中身が ?id= などで決まる画面は sitemap に入れない
SITEMAP = []   # write() が、検索に出してよいページ（noindex でない .html）を集める。main() の最後に sitemap.xml にする


def seo_tags(path, text):
    """検索に出してよいページに、正しいアドレス（canonical）と、共有したときの題名・説明（OGP）を足す"""
    url = SITE_URL + (str(path)[:-len("index.html")] if str(path).endswith("index.html") else str(path))
    t = re.search(r"<title>(.*?)</title>", text, re.S)
    d = re.search(r'<meta name="description" content="([^"]*)"', text)
    tags = f'<link rel="canonical" href="{url}">\n'
    if GSC_VERIFY and path == "index.html":
        tags += f'<meta name="google-site-verification" content="{esc(GSC_VERIFY)}">\n'
    if t:
        tags += (f'<meta property="og:type" content="website">\n<meta property="og:site_name" content="{esc(SITE_NAME)}">\n'
                 f'<meta property="og:title" content="{t.group(1)}">\n<meta property="og:url" content="{url}">\n'
                 '<meta name="twitter:card" content="summary">\n')
        if d:
            tags += f'<meta property="og:description" content="{d.group(1)}">\n'
    return url, tags


# ホーム画面のアイコンと manifest（2026-12-19 成長の打ち手）。display は browser にする。standalone にすると、
# iPhone ではホーム画面から開いたページの記録（localStorage）とログインが Safari と別になり、続きから学べなくなるため
HOME_ICON = (f'<link rel="apple-touch-icon" href="{BASE}assets/icons/apple-touch-icon.png">'
             f'<link rel="manifest" href="{BASE}manifest.webmanifest">'
             '<meta name="apple-mobile-web-app-title" content="S2D"><meta name="theme-color" content="#12314f">\n')
MANIFEST = {"name": "Satellite to Decision", "short_name": "S2D", "lang": "ja",
            "start_url": f"{BASE}my/?from=home-icon", "scope": BASE, "display": "browser",
            "background_color": "#12314f", "theme_color": "#12314f",
            "icons": [{"src": f"{BASE}assets/icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any maskable"},
                      {"src": f"{BASE}assets/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}]}


def write(path, text):
    p = OUT / path
    p.parent.mkdir(parents=True, exist_ok=True)
    if (str(path).endswith(".html") and "</head>" in text and 'name="robots" content="noindex' not in text
            and 'rel="canonical"' not in text and str(path) != "404.html" and "http-equiv=\"refresh\"" not in text):
        url, tags = seo_tags(path, text)
        text = text.replace("</head>", tags + "</head>", 1)
        if not str(path).startswith(SITEMAP_SKIP):
            SITEMAP.append(url)
    if str(path).endswith(".html") and "</body>" in text and "cloudflareinsights" not in text:
        i = text.rfind("</body>")
        text = text[:i] + CF_BEACON + text[i:]
    # スマホのホーム画面に置いたときのアイコン（2026-12-19 成長の打ち手。SVG の icon だけだと iPhone は画面の縮小が並ぶ）
    if str(path).endswith(".html") and "</head>" in text and "apple-touch-icon" not in text:
        text = text.replace("</head>", HOME_ICON + "</head>", 1)
    # 友だちの紹介のリンクを覚えるため、どのページにも store.js を入れる（入っていないページだけ）
    if str(path).endswith(".html") and "</body>" in text and "assets/store.js" not in text:
        i = text.rfind("</body>")
        text = text[:i] + f'<script src="{BASE}assets/store.js"></script>\n' + text[i:]
    p.write_text(text, encoding="utf-8")


def head(title, desc, r, extra=""):
    t = f"{title}｜{SITE_NAME}" if title else f"{COURSE_NAME}｜{SITE_NAME}"
    return f"""<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{esc(t)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="icon" href="{r}assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{r}assets/site.css">
{extra}</head>
"""


# ---------------------------------------------------------------- 公開側の枠
BRAND_COPY = "衛星を軸に。"   # 全体の決め台詞（2026-12-09 佐藤さんの決定。前は「衛星データの、先輩の代わりに。」）
LINE_URL = "https://line.me/R/ti/p/@690hrwei"   # LINE の記事の配信（友だち追加。火・金の朝）
# 発信とトップの読者（2026-12-08 決定。正本は spacify-jp/eisei-kouza の patterns/persona.md）
PERSONA = ("サテライトデータビジネス検定を受けようとしている社会人", "宇宙産業への転職を考えている人")
# メインの3つの場面（2026-12-08 佐藤さんの決定。絶対）。トップ・講座・各ページの訴求はこの3つに寄せる
# トップの「3つの場面」。見出しは読み手の困りごと（〜できない・〜がない）で書く（2026-12-09 佐藤さんの指示）。(場面, 困りごとの見出し, 説明, 入口)
SCENES = [("新しい分野", "衛星データのことを、社内で聞ける人がいない",
           "衛星データは新しい分野で、教えられる人が社内にいないことがよくあります。何から、どの順に学ぶかを、1ステップ約5分の講座と練習問題で示します。",
           [("learn/#quiz", "まず10問力試し（無料・約5分）"), ("learn/#ch01", "無料の第1章から読む"), ("learn/#glossary", "用語集で言葉を確かめる")]),
          ("転職", "会社の研修がないので、ひとりで学ぶしかない",
           "宇宙業界への転職を考えていると、社内の研修には頼れません。業界の仕事の地図と、今の経験との対応表、最後まで進める学ぶ順番を用意しました。",
           [("career/intro/", "無料の「宇宙業界の仕事入門」"), ("career/", "宇宙業界で働きたい方へ"), ("career/#skills", "経験と仕事の対応表")]),
          ("評価の物差しがない", "名刺や履歴書に書いて、知識の水準を伝えたい",
           "新しい分野では、どれだけ分かっているかを、名刺や履歴書で伝える方法が限られます。外部のサテライトデータビジネス検定の準備に加えて、当社の独自資格の合格者は、名刺や履歴書に「SD認定」と書けます。「SD認定」は Satellite to Decision（Spacify合同会社が運営）独自の認定で、サテライトデータビジネス検定とは別のものです。",
           [("exam/", "試験情報と勉強法"), ("exam/#kakomon", "過去問について"), ("courses/#certs", "独自資格（SD認定）を見る")]),
          ("業界の事例", "担当業界の最新活用事例が少ない",
           "衛星データの活用事例は増えていますが、自分の担当業界の新しい事例を探すのは手間がかかります。公開資料をもとに、業界ごとの活用事例とニュースを、出典つきで整理しています。",
           [("articles/", "業界から事例を探す"), ("articles/all/", "新しい活用事例とニュース"), ("reports/", "業界別レポート")])]
# 上のメニュー（2026-12-14 佐藤さんの決定）。私たちについて → AI に聞く → 学ぶ → 業界レポート → 法人の方へ → ニュース（いちばん下）
# 学ぶ・レポート・ニュースの中は、衛星の4分野（観測・測位・通信・気象）の見出しで分ける。1つのページが複数の分野に出てよい（コピーはしない）
# 2026-12-19 佐藤さんの指示で、学ぶの次に「衛星データ解析」（lab/。学ぶには含めない）、「業界レポート」は「業界レポート」に。
# ニュースと言語は、いちばん右の「…」にまとめ、押すと開く（MORE_NAV。nav_links）
PUB_NAV = [("about/", "私たちについて"), ("ai/", "サットAIにきく"), ("courses/", "学ぶ"), ("lab/", "衛星データ解析"), ("reports/", "業界レポート"), ("business/", "法人の方へ")]
MORE_NAV = ("news/", "ニュース")
FIELDS = [("eo", "観測"), ("gnss", "測位"), ("com", "通信"), ("wx", "気象")]
FIELD_NAME = dict(FIELDS + [("cross", "分野をまたぐ"), ("pol", "政策")])
_CERTS = {c["id"]: c for c in certs.load(ROOT)["certs"]}


def _cert_row(cid):
    c = _CERTS[cid]
    return (f"courses/{cid}/", c["course"], certs.status(c))


# 「学ぶ」の中身。url が空のものは準備中（メニューではリンクにしない。学ぶのトップでは予約の入口を出す）
# 分野の講座（scripts/fields.py。course/fields/<id>/ に course.json と ch01.json がそろったものだけ「公開中」でリンクにする）
_FIELD_COURSES = {c["id"]: c for c in fields.load(ROOT)}


def _field_row(cid, title):
    c = _FIELD_COURSES.get(cid)
    return (f"courses/{cid}/", c["title"], "公開中") if c else ("", title, "準備中")


LEARN_MENU = [("eo", [("courses/sdb/", "サテライトデータビジネス検定 対策講座", "公開中"), _cert_row("analysis"), _field_row("eo-basic", "地球観測の基礎講座")]),
              ("gnss", [_field_row("gnss-basic", "衛星測位（GNSS・みちびき）の基礎講座"), _field_row("gnss-biz", "測位ビジネス活用講座")]),
              ("com", [_field_row("satcom-basic", "衛星通信の基礎講座"), _field_row("satcom-biz", "衛星通信ビジネス活用講座")]),
              ("wx", [_field_row("wx-basic", "気象衛星の基礎講座"), _field_row("wx-data", "気象データ活用講座")]),
              ("cross", [_cert_row("marketer"), _field_row("satdev-basic", "衛星開発の基礎講座"), _field_row("space-dc", "データセンター衛星の基礎講座"), _field_row("space-transport", "宇宙輸送の技術とビジネス講座"), ("career/intro/", "宇宙業界の仕事入門", "無料")])]
# 分野ごとの業界（業界レポートの中）。観測は data/reports.json の公開中のレポートと、業界から事例を探す（articles/）
REPORT_FIELD_INDUSTRIES = {"gnss": "建設・農機の自動運転・物流・ドローン", "com": "海運・山間地と離島・災害時の通信・IoT", "wx": "エネルギー・農業・小売・航空と海運"}


def _report_menu():
    reps = json.loads((ROOT / "data" / "reports.json").read_text(encoding="utf-8")).get("items", [])
    eo = [(f"reports/{it['id']}/", re.sub(r"^.*（(.+)）$", r"\1", it["industry"]) + "の業界別レポート", "公開中")
          for it in reps if it.get("ready") and (ROOT / "data" / "reports" / f"{it['id']}-summary.html").exists()]
    eo.append(("articles/", "業界から活用事例を探す", "無料"))
    # 配れる無料レポート（data/free-reports.json。公開の新しい2本と一覧。2026-12-17）
    fr = sorted([it for it in json.loads((ROOT / "data" / "free-reports.json").read_text(encoding="utf-8")).get("items", []) if it.get("status") == "published"],
                key=lambda it: it.get("date", ""), reverse=True)
    cross = [(it["path"], it.get("short") or it["title"], "無料・PDF" if it.get("pdf") else "無料") for it in fr[:2]]
    if len(fr) > 2:
        cross.append(("reports/free/", "無料レポートの一覧", "無料"))
    cross += [("reports/#market", "市場レポート（一部公開）", "無料"), ("reports/#map", "業界マップ（一部）", "無料")]
    if usetime.ready(ROOT):   # 使いどきカレンダーは、実証の中身が入って見本でなくなってからメニューに載せる
        cross.insert(0, ("articles/calendar/", "衛星データの使いどきカレンダー", "無料"))
    return ([("eo", eo)] + [(k, [("", REPORT_FIELD_INDUSTRIES[k], "準備中")]) for k in ("gnss", "com", "wx")]
            + [("cross", cross)])


REPORT_MENU = _report_menu()
NEWS_MENU = [(k, [(f"news/?f={k}", f"{n}のニュース", "")]) for k, n in FIELDS] + [("cross", [("news/?f=pol", "政策の解説", ""), ("agencies/", "宇宙機関の新しい動き", "ESA・NASA・JAXA・ISRO")])]
# (メニュー, 上に置く「トップへ」の行)。学ぶは「学ぶ」を押せばトップに行くので、トップへの行は置かない（佐藤さんの指示）
# 衛星データ解析（lab/。2026-12-19 佐藤さんの指示「衛星データ解析のメニューを追加」「データ解析は、学ぶに含めないで」）。
# 公開中のツール（flood.LAB_READY）だけをリンクにし、試作のものは出さない。InSAR（地面の動き）は 2026-12-19 に能登半島地震の例で公開（scripts/insar.py）
ANALYSIS_DESC = {"lab/flood/": "地図で範囲を囲み、大雨の日を入れると、レーダー衛星の前後の画像から浸水域を推定します。",
                 "lab/buildings/": "光学衛星の2つの年の画像を比べて、新しい建物や造成地の候補を探します。",
                 "lab/veg/": "2つの時期の NDVI（植物の多さ）を計算して比べます。",
                 "lab/burn/": "火事の焼け跡や伐採の跡を、前後の画像の比べ方で探します。",
                 "lab/water/": "水域と雪の広がりを、光学衛星の画像から数えます。",
                 "lab/ash/": "噴火の前後の画像を比べて、火山灰で植物が覆われた所の候補を探します。",
                 "lab/rice/": "レーダー衛星の4〜9月の画像を並べて、水田の候補と田植えのころを推定します。",
                 "lab/no2/": "Sentinel-5P が測った二酸化窒素の月ごとの平均を、日本のまわりの地図と都市ごとのグラフで見ます。",
                 "lab/ocean/": "Sentinel-3 が測った海の色から、植物プランクトンの多さの月ごとの移り変わりを見ます。",
                 "lab/landcover/": "土地被覆の地図から、森・畑・建物などの面積を数えます。",
                 "lab/insar/": "2回のレーダーの観測の「ずれ」から、能登半島地震で地面がどれだけ動いたかを地図で見ます。"}
ANALYSIS_MENU = [("eo", [(u, t + "を調べる", "無料") for k, u, t in flood.MENU if flood.LAB_READY.get(k)])]
NAV_MENUS = {"courses/": (LEARN_MENU, ""), "lab/": (ANALYSIS_MENU, "衛星データ解析のトップへ"), "reports/": (REPORT_MENU, "業界レポートのトップへ"), "news/": (NEWS_MENU, "ニュースのトップへ")}
NAV_ALIAS = {"articles/": "reports/", "news/": "more"}   # 業界から事例を探す（articles/）は、業界レポートの中
CARET = '<svg class="dd-caret" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3"/></svg>'


def field_rows(groups, r):
    """分野の見出し（色つきの札）と、その下の行"""
    out = []
    for k, rows in groups:
        items = "".join(
            (f'<a href="{r}{u}"><span>{esc(t)}</span>{f"<small>{esc(st)}</small>" if st else ""}</a>' if u else
             f'<span class="dd-soon"><span>{esc(t)}</span><small>{esc(st)}</small></span>') for u, t, st in rows)
        out.append(f'<div class="dd-grp"><p class="dd-field f-{k}">{FIELD_NAME[k]}</p>{items}</div>')
    return "".join(out)


def nav_links(r, active=""):
    """公開側の上部メニュー。学ぶ・業界レポート・ニュースは、カーソルを合わせると4分野ごとの中身が開く。
    スマホでは右の ∨ を押すと開く（項目の名前を押すと、それぞれのトップへ行く）"""
    active = NAV_ALIAS.get(active, active)
    out = []
    for u, t in PUB_NAV:
        cur = ' aria-current="page"' if u == active else ""
        if u not in NAV_MENUS:
            out.append(f'<a href="{r}{u}"{cur}>{t}</a>')
            continue
        groups, top = NAV_MENUS[u]
        toplink = f'<a class="dd-top" href="{r}{u}">{top} →</a>' if top else ""
        side = " dd-r" if u in ("reports/", "business/") else ""
        out.append(f'<div class="dd nav-dd{side}"><a href="{r}{u}"{cur} aria-haspopup="true">{t}{CARET}</a>'
                   f'<button type="button" class="dd-tog" aria-expanded="false" aria-label="{t}の中を開く" '
                   f'onclick="var d=this.parentNode;d.classList.toggle(\'open\');this.setAttribute(\'aria-expanded\',d.classList.contains(\'open\'))">{CARET}</button>'
                   f'<div class="dd-menu dd-fields" role="menu">{toplink}<div class="dd-grid{" one" if len(groups) == 1 else ""}">{field_rows(groups, r)}</div></div></div>')
    out.append(more_menu(r, active == "more"))   # ニュースと言語は「…」の中（押すと開く）
    return "".join(out)


MORE_JS = ("<script>document.addEventListener('click',function(e){document.querySelectorAll('.more-dd.open').forEach(function(d){"
           "if(!d.contains(e.target)){d.classList.remove('open');d.querySelector('.more-btn').setAttribute('aria-expanded','false')}})});"
           "document.addEventListener('keydown',function(e){if(e.key==='Escape')document.querySelectorAll('.more-dd.open').forEach(function(d){d.classList.remove('open')})});</script>")


def more_menu(r, cur=False):
    """いちばん右の「…」（2026-12-19 佐藤さんの指示「言語とニュースを…みたいに表記して、クリックして開けるように」）。
    カーソルを合わせても開かず、押したときだけ開く。中はニュース（4分野）と言語の切り替え。スマホのメニューでは「ニュース・言語」と出す"""
    u, t = MORE_NAV
    groups, top = NAV_MENUS[u]
    news = (f'<p class="dd-head">{t}</p><a class="dd-top" href="{r}{u}">{top} →</a>'
            f'<div class="more-news">{field_rows(groups, r)}</div>')
    langs = f'<p class="dd-head">言語 / Language</p><div class="more-lang">{intl.lang_items(r, "ja")}</div>'
    cc = " is-cur" if cur else ""
    return (f'<div class="dd more-dd{cc}"><button type="button" class="more-btn" aria-haspopup="true" aria-expanded="false" aria-label="ニュースと言語"'
            f' onclick="var d=this.parentNode;d.classList.toggle(\'open\');this.setAttribute(\'aria-expanded\',d.classList.contains(\'open\'))">'
            f'<span class="more-dots" aria-hidden="true">…</span><span class="more-lbl">ニュース・言語</span>{CARET}</button>'
            f'<div class="dd-menu more-menu" role="menu">{news}{langs}</div></div>{MORE_JS}')


def pub_page(path, title, desc, body, active="", extra_head="", page="", scripts=()):
    r = rel(path)
    attrs = f' data-page="{page}" data-root="{r}"' if page else ""
    js = "".join(f'<script src="{r}{x}"></script>\n' for x in scripts)
    nav = nav_links(r, active)
    write(path, head(title, desc, r, extra_head) + f"""<body class="pub"{attrs}>
<header class="pub-head"><div class="in">
  <a class="logo" href="{r}">{LOGO}<span><b>{SITE_NAME}</b><small>{BRAND_COPY}</small></span></a>
  <button class="menu-btn" type="button" aria-expanded="false" onclick="document.body.classList.toggle('menu-open');this.setAttribute('aria-expanded',document.body.classList.contains('menu-open'))">{ico('menu')}メニュー</button>
  <nav class="pub-nav" aria-label="サイトの案内">{nav}<a class="btn gold" href="{r}my/">学習ページへ</a></nav>
</div></header>
<main>
{body}
</main>
{pub_foot(r)}
{js}</body></html>
""")


def pub_foot(r):
    return f"""<footer class="pub-foot"><div class="in">
  <div><a class="logo" href="{r}">{LOGO}<span><b>{SITE_NAME}</b><small>{BRAND_COPY}</small></span></a>
    <p style="margin:14px 0 0;max-width:26em">衛星データのことを社内で聞ける人がいないとき、ひとりで学ぶとき、学んだことを名刺や履歴書に書きたいときに。衛星データの講座と、検定の準備をまとめています。</p></div>
  <div><h4>学ぶ</h4><ul><li><a href="{r}courses/">学ぶ</a></li><li><a href="{r}courses/sdb/">検定対策講座</a></li><li><a href="{r}exam/">試験情報と勉強法</a></li><li><a href="{r}career/">宇宙業界で働きたい方へ</a></li><li><a href="{r}glossary/">用語集</a></li><li><a href="{r}my/">学習ページ</a></li></ul></div>
  <div><h4>業界レポート</h4><ul><li><a href="{r}reports/">業界レポート</a></li><li><a href="{r}articles/">業界から事例を探す</a></li><li><a href="{r}news/">ニュース</a></li><li><a href="{r}articles/cases/">活用事例</a></li><li><a href="{r}articles/reports/">市場レポート</a></li><li><a href="{r}videos/">動画</a></li></ul></div>
  <div><h4>私たちについて</h4><ul><li><a href="{r}about/">私たちについて</a></li><li><a href="{r}about/#policy">中立性の方針</a></li><li><a href="{r}ai/">サットAIに聞く</a></li><li><a href="{r}business/">法人の方へ</a></li><li><a href="{r}space/">サットSPACE（交流の場）</a></li><li><a href="{r}faq/">よくある質問</a></li><li><a href="{r}partner/">紹介パートナー（アフィリエイト）</a></li><li><a href="{r}contact/">お問い合わせ</a></li></ul></div>
  <p class="fine"><a href="{r}legal/">特定商取引法に基づく表示</a>　<a href="{r}privacy/">プライバシーポリシー</a>　<a href="{r}terms/">利用規約</a>　<a href="{r}feedback/">ご意見を送る</a>　<a href="https://note.com/s_to_decision" target="_blank" rel="noopener">note</a><br>運営会社　Spacify合同会社（{SITE_NAME}）</p>
</div></footer>"""


FLAGS = {  # 事業展開の国の旗（data/team.json の regions。外から読み込まず、SVG を直に書く。2026-12-16）
    "de": ("ドイツ", '<rect width="30" height="6.67" fill="#000"/><rect y="6.67" width="30" height="6.67" fill="#dd0000"/><rect y="13.33" width="30" height="6.67" fill="#ffce00"/>'),
    "ca": ("カナダ", '<rect width="30" height="20" fill="#fff"/><rect width="7.5" height="20" fill="#d52b1e"/><rect x="22.5" width="7.5" height="20" fill="#d52b1e"/><polygon points="15.0,3.5 15.9,5.5 17.1,4.8 16.8,7.7 18.6,6.1 18.9,7.1 20.7,6.8 20.1,8.7 21.0,9.3 18.6,11.6 19.2,12.9 15.6,12.3 15.3,15.5 14.7,15.5 14.4,12.3 10.8,12.9 11.4,11.6 9.0,9.3 9.9,8.7 9.3,6.8 11.1,7.1 11.4,6.1 13.2,7.7 12.9,4.8 14.1,5.5" fill="#d52b1e"/>'),
    "jp": ("日本", '<rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="6" fill="#bc002d"/>'),
    "tw": ("台湾", '<rect width="30" height="20" fill="#fe0000"/><rect width="15" height="10" fill="#000095"/><polygon points="7.50,1.40 8.07,2.87 9.30,1.88 9.06,3.44 10.62,3.20 9.63,4.43 11.10,5.00 9.63,5.57 10.62,6.80 9.06,6.56 9.30,8.12 8.07,7.13 7.50,8.60 6.93,7.13 5.70,8.12 5.94,6.56 4.38,6.80 5.37,5.57 3.90,5.00 5.37,4.43 4.38,3.20 5.94,3.44 5.70,1.88 6.93,2.87" fill="#fff"/><circle cx="7.5" cy="5" r="2" fill="#000095"/><circle cx="7.5" cy="5" r="1.7" fill="#fff"/>'),
}


def regions_html(t, cls="tb-regions"):
    """国旗を並べて「ドイツ、カナダ、日本、台湾にて事業展開中」（data/team.json の regions・regionText）"""
    if not t.get("regions"):
        return ""
    fl = "".join(f'<span class="flag" title="{FLAGS[k][0]}"><svg viewBox="0 0 30 20" role="img" aria-label="{FLAGS[k][0]}の国旗">{FLAGS[k][1]}</svg><em>{FLAGS[k][0]}</em></span>'
                 for k in t["regions"] if k in FLAGS)
    hq = f'本社は{esc(t["hq"])}。' if t.get("hq") else ""
    rc = t.get("reach") or {}
    reach = (f'<span class="rg-reach">{esc(rc["lead"])} <b>{esc(rc["num"])}</b><small>（{esc(rc.get("asof", ""))}）</small></span>'
             if rc.get("lead") and rc.get("num") else "")
    return f'<p class="{cls}"><span class="flags">{fl}</span><span class="rg-txt">{hq}{esc(t.get("regionText", ""))}</span>{reach}</p>'


def team_data():
    p = ROOT / "data" / "team.json"
    t = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    return t if (t.get("show") or os.environ.get("TEAM_PREVIEW")) and t.get("orgs") else None


def team_band(r=""):
    """運営・監修メンバーの帯（data/team.json）。紺の見出しの帯の中に置く。show が false なら何も出さない。
    トップ・学ぶ・各講座・業界レポート・市場を読むに出す（2026-12-16 佐藤さんの依頼。機関の名前は在籍の確認がとれたものだけ）"""
    p = ROOT / "data" / "team.json"
    t = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    if not (t.get("show") or os.environ.get("TEAM_PREVIEW")) or not t.get("orgs"):
        return ""
    orgs = "".join(f"<b>{esc(o)}</b>" for o in t["orgs"])
    note = f'<small>{esc(t["note"])}</small>' if t.get("note") else ""
    more = f'<a href="{r}{t["link"]}">運営について →</a>' if t.get("link") else ""
    return (f'<div class="team-band"><span class="tb-lb">{esc(t.get("label", "運営・監修"))}</span>'
            f'<p><span class="tb-orgs">{orgs}</span><span class="tb-txt">{esc(t.get("text", ""))}</span>{more}</p>{regions_html(t)}{note}</div>')


def team_section(r=""):
    """「私たちについて」の運営・監修メンバー（about/#team）。data/team.json の members（{role, career, name?}。経歴は本人に確かめた事実だけ）。show が false なら出さない"""
    t = team_data()
    if not t:
        return ""
    rows = "".join(f'<li><b>{esc(m.get("name") or m.get("role", ""))}</b>{f"<i>{esc(m['role'])}</i>" if m.get("name") and m.get("role") else ""}<span>{esc(m["career"])}</span></li>'
                   for m in t.get("members", []))
    orgs = "、".join(esc(o) for o in t["orgs"])
    return f"""<section class="ab-sec" id="team"><div class="wrap narrow0"><p class="eyebrow rv">Team</p><h2 class="rv">運営・監修メンバー</h2>
<p class="ab-sub rv">{orgs}{esc(t.get("text", ""))}。{esc(t.get("note", ""))}。</p>
{regions_html(t, "ab-regions rv")}
{f'<figure class="team-fig rv"><img src="{r}{t["image"]}" alt="{esc(t.get("imageAlt", ""))}" width="1600" height="900" loading="lazy"></figure>' if t.get("image") else ''}
{f'<h3 class="team-h rv">{esc(t.get("pillarsTitle", ""))}</h3><div class="team-pillars rv">' + "".join(f'<div><b>{esc(x["h"])}</b><p>{esc(x["d"])}</p></div>' for x in t["pillars"]) + '</div>' if t.get("pillars") else ''}
{f'<ul class="team-list rv">{rows}</ul>' if rows else ''}</div></section>
"""


def pagehead(title, lead="", crumbs=(), eyebrow="", team=False):
    cr = ""
    if crumbs:
        cr = '<div class="crumbs">' + '<span>›</span>'.join(f'<a href="{u}">{esc(t)}</a>' if u else esc(t) for u, t in crumbs) + "</div>"
    return f"""<div class="pagehead">{ORBIT}<div class="wrap">{cr}
  {f'<p class="eyebrow">{eyebrow}</p>' if eyebrow else ''}<h1>{esc(title)}</h1>{f'<p>{lead}</p>' if lead else ''}{team_band(_r_of(crumbs)) if team else ''}</div></div>"""


def _r_of(crumbs):
    """見出しのパンくずの最初（トップ）の行き先から、サイトのいちばん上への相対パスを取る"""
    return crumbs[0][0] if crumbs and crumbs[0][0] else ""


AB_ORBITS = """<svg class="ab-orbits" viewBox="0 0 800 800" aria-hidden="true" fill="none">
  <g class="ab-ring r1"><ellipse cx="400" cy="400" rx="360" ry="150" stroke="#59a5e0" stroke-opacity=".35" stroke-dasharray="2 8"/><circle cx="760" cy="400" r="7" fill="#e0a21b"/></g>
  <g class="ab-ring r2"><ellipse cx="400" cy="400" rx="270" ry="112" stroke="#59a5e0" stroke-opacity=".5"/><circle cx="130" cy="400" r="4.5" fill="#fff"/></g>
  <g class="ab-ring r3"><ellipse cx="400" cy="400" rx="180" ry="75" stroke="#59a5e0" stroke-opacity=".4" stroke-dasharray="1 6"/><circle cx="580" cy="400" r="3.5" fill="#9fd0ff"/></g>
  <circle cx="400" cy="400" r="54" fill="#1f5f99" fill-opacity=".45"/><circle cx="400" cy="400" r="54" stroke="#59a5e0" stroke-opacity=".5"/></svg>"""


def ab_hero(r, eyebrow, h1, lead, extra="", team=False):
    """「私たちについて」と同じ見出しの帯（紺の背景に回る軌道）。学ぶ・業界レポートのトップでも使う（2026-12-14）"""
    return f"""<section class="ab-hero">{AB_ORBITS}
  <div class="wrap"><div class="crumbs"><a href="{r}">トップ</a></div><p class="eyebrow">{eyebrow}</p>
  <h1>{h1}</h1>
  <p class="ab-lead">{lead}</p>{extra}{team_band(r) if team else ''}</div>
  <span class="ab-stars" aria-hidden="true"></span></section>
"""


# ---------------------------------------------------------------- 学習側の枠
SIDE = [
    [("my/", "home", "講座トップ", ""), ("my/flow/", "flow", "学習フロー", ""), ("my/course/", "book", "コース", "")],
    [("my/summary/", "chart", "学習レポート", ""), ("my/review/", "review", "問題復習", "hot"), ("my/search/", "search", "用語検索", ""),
     ("learn/#diag", "diag", "弱点診断", ""), ("learn/#cards", "cards", "暗記カード", "")],
    [("my/note/", "note", "マイノート", ""), ("my/sticky/", "sticky", "メモ", ""), ("my/challenge/", "flag", "チャレンジ", "")],
    [("my/notice/", "bell", "お知らせ", ""), ("my/guide/", "help", "操作ガイド", ""), ("my/settings/", "gear", "記録と設定", "")],
    [("my/plan/", "user", "会員プラン", ""), ("ai/", "help", "サットAIに聞く", ""), ("space/app/", "user", "サットSPACE", "")],
]
COURSE_TABS = [("my/", "講座トップ"), ("my/flow/", "学習フロー"), ("my/course/", "コース")]


# 学習ページの上の帯：講座のタブ（講座ごとに進み具合を分けて持つ。検定対策講座以外は scripts/certs.py）
# 宇宙業界の仕事入門（無料。scripts/career_intro.py）も、同じ学習画面の講座の1つとして並べる
LEARN_COURSES = [("sdb", "my/", "検定対策講座"), ("career", "my/career/", "仕事入門（無料）"), ("marketer", "my/marketer/", "ビジネス活用講座"), ("analysis", "my/analysis/", "解析エンジニア講座")]
# 上の帯の右端「すべての講座」：学ぶのメニュー（LEARN_MENU）の講座を分野の札ごとに並べ、学習のホームへつなぐ
# 紹介ページ（courses/<id>/）を学習のホームに読み替える。分野の講座は learn/<id>/（learnHome）
LEARN_HOME = {"courses/sdb/": ("sdb", "my/"), "courses/marketer/": ("marketer", "my/marketer/"),
              "courses/analysis/": ("analysis", "my/analysis/"), "career/intro/": ("career", "my/career/")}


def course_switch(r, course):
    tabs = "".join(f'<a href="{r}{u}"{" aria-current=\"page\"" if c == course else ""}>{t}</a>' for c, u, t in LEARN_COURSES)
    grps, n = [], 0
    for k, rows in LEARN_MENU:
        items = ""
        for u, t, st in rows:
            if not u:
                continue
            c, home = LEARN_HOME.get(u, (u.split("/")[1], "learn/" + u.split("/")[1] + "/"))
            n += 1
            tag = "学習中" if c == course else ("無料" if st == "無料" else "")
            items += f'<a href="{r}{home}"{" aria-current=\"page\"" if c == course else ""}><span>{esc(t)}</span>{f"<small>{tag}</small>" if tag else ""}</a>'
        if items:
            grps.append(f'<div class="dd-grp"><p class="dd-field f-{k}">{FIELD_NAME[k]}</p>{items}</div>')
    return (f'<div class="m-band"><div class="in cs-wrap"><nav class="course-switch" aria-label="講座の切り替え">{tabs}</nav>'
            f'<details class="cs-all"><summary>{ico("list")}<span class="cs-l">すべての講座</span><span class="cs-s">全講座</span><b>{n}</b>{CARET}</summary>'
            f'<div class="cs-pop" role="navigation" aria-label="すべての講座"><p class="cs-head">学ぶ講座を選ぶ<small>会員プランで全講座見放題</small></p>'
            f'<div class="cs-grid">{"".join(grps)}</div><a class="cs-more" href="{r}courses/">講座の紹介と選び方を見る</a></div></details></div></div>')


def member_page(path, page_id, title, body, tabs=False, scripts=(), course="sdb"):
    r = rel(path)
    me = str(Path(path).parent).replace("\\", "/") + "/"
    side = "".join('<div class="grp">' + "".join(
        f'<a href="{r}{u}"{" aria-current=\"page\"" if u == me else ""}>{ico(i)}<span>{t}</span>{"<span class=\"hot\">人気</span>" if b == "hot" else ""}</a>'
        for u, i, t, b in g if course == "sdb" or not u.startswith("learn/")) + "</div>" for g in SIDE)
    ctabs = ""
    if tabs:
        ctabs = (f'<div class="course-tabs"><div class="ct-name"><i>{ico("book")}</i>{COURSE_NAME}</div><nav aria-label="講座の中の案内">'
                 + "".join(f'<a href="{r}{u}"{" aria-current=\"page\"" if u == me else ""}>{t}</a>' for u, t in COURSE_TABS) + "</nav></div>")
    js = "".join(f'<script src="{r}{s}"></script>\n' for s in ("assets/store.js", "assets/sync.js", "assets/outline.js", "assets/notices.js", "assets/articles.js", *scripts, "assets/my.js"))
    write(path, head(title, f"{COURSE_NAME}の学習ページ。{title}。", r, '<meta name="robots" content="noindex">\n') + f"""<body class="member" data-page="{page_id}" data-root="{r}">
<header class="m-head"><div class="in">
  <a class="logo" href="{r}my/">{LOGO}<span><b>{SITE_NAME}</b><small>学習ページ</small></span></a>
  <details class="m-menu"><summary>{ico('menu')}<span>メニュー</span></summary>
    <nav class="m-menu-pop" aria-label="メニュー">
      <button type="button" class="m-side-open" onclick="this.closest('details').open=false;document.body.classList.add('side-open')">{ico('book')}<span>学習のメニュー</span></button>
      <a href="{r}courses/">{ico('list')}<span>講座一覧</span></a>
      <a href="{r}exam/">{ico('exam')}<span>試験情報</span></a>
      <a href="{r}my/guide/">{ico('help')}<span>操作ガイド</span></a>
      <a href="{r}my/search/">{ico('search')}<span>用語検索</span></a>
      <a href="{r}">{ico('home')}<span>サイトのトップ</span></a>
      <a href="{r}login/" data-acct>{ico('user')}<span>ログイン</span></a>
      <p class="m-menu-head">言語 / Language</p>{intl.lang_items(r, "ja")}
    </nav></details>
</div></header>
{course_switch(r, course)}
<div class="m-scrim" onclick="document.body.classList.remove('side-open')"></div>
<div class="m-body">
  <aside class="m-side" aria-label="学習のメニュー"><nav>{side}</nav>
    <p class="side-note">学習の記録は、このブラウザの中に保存されます。ログインすると、ほかの端末でも続きから学べます。</p></aside>
  <div class="m-main">{ctabs}
{body}
  </div>
</div>
<footer class="m-foot"><a href="{r}about/">このサイトについて</a><a href="{r}terms/">利用規約</a><a href="{r}privacy/">プライバシーポリシー</a><a href="{r}legal/">特定商取引法に基づく表示</a><a href="{r}contact/">お問い合わせ</a><a href="{r}feedback/">ご意見を送る</a><span>{SITE_NAME}　運営会社　Spacify合同会社</span></footer>
<script>document.addEventListener("click", e => document.querySelectorAll("details.m-menu[open],details.cs-all[open]").forEach(d => {{ if (!d.contains(e.target)) d.open = false; }}));
(() => {{ const n = document.querySelector(".course-switch"), a = n && n.querySelector("[aria-current]"); if (a && n.scrollWidth > n.clientWidth) n.scrollLeft = a.offsetLeft - (n.clientWidth - a.offsetWidth) / 2; }})();</script>
{js}</body></html>
""")


def learn_shell(path, title, course, course_js, base="", tail=None, streak=True, theme=""):
    """検定対策講座以外の学習画面（learn/<講座>/）の枠。中身の表示は learn/engine.js（data-course で講座を分ける）。
    base：無料の章のファイルの置き場（course.js の chapters[].file の前に付く。会員の章だけの講座は空）
    tail：focus.js と engine.js の代わりに読むスクリプト（レポートを読む画面は、本文を受け取ってから engine.js を読む）
    streak：連続学習日数を出すか。theme："light" なら、端末が暗い表示でも白の背景にする"""
    r = rel(path)
    js = "".join(f'<script src="{r}{x}"></script>\n' for x in ([course_js] if course_js else []) + list(tail or ["learn/focus.js", "learn/engine.js"]))
    write(path, f"""<!doctype html>
<html lang="ja"{f' data-theme="{theme}"' if theme else ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{esc(title)}｜{SITE_NAME}</title>
<meta name="robots" content="noindex">
<link rel="icon" href="{r}assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{r}learn/app.css">
</head>
<body data-root="{r}" data-course="{course}"{f' data-base="{base}"' if base else ""}>
<header class="bar">
  <div class="bar-in">
    <button class="tocbtn" id="tocbtn" type="button" aria-controls="nav" aria-expanded="false" hidden><span class="burger" aria-hidden="true"></span>目次</button>
    <div class="crumb" id="crumb"></div>
    {'<div class="streak" id="streak" aria-label="連続学習日数"></div>' if streak else ""}
    <a class="acct" href="{r}login/" data-acct>ログイン</a>
  </div>
  <div class="prog" id="prog" aria-label="進み具合" hidden>
    <ol class="segs" id="segs"></ol>
    <div class="pmeta"><span class="pct" id="pct">0%</span><span id="left"></span></div>
    <div class="fill" id="fill" hidden></div>
  </div>
</header>
<div class="scrim" id="scrim" hidden></div>
<div class="wrap">
  <nav class="steps" id="nav" aria-label="ステップ"></nav>
  <main><div class="card" id="view"></div></main>
</div>
<footer class="foot" id="foot"></footer>
<script src="{r}assets/store.js"></script>
<script src="{r}assets/sync.js"></script>
{js}</body>
</html>
""")


# ---------------------------------------------------------------- 講座のデータ（目次）
def build_outline():
    out = subprocess.run(["node", str(ROOT / "scripts" / "outline.mjs")], capture_output=True, text=True, check=True).stdout
    write("assets/outline.js", out)
    return json.loads(out[out.index("window.OUTLINE = ") + 17:].rstrip().rstrip(";"))


# ---------------------------------------------------------------- 記事の取り込み
VARS = {}


def var(key):
    v = VARS
    for k in key.split("."):
        v = v.get(k, {}) if isinstance(v, dict) else {}
    return str(v) if v not in ({}, None) else ""


CITE = re.compile(r"(?<![\]\w])\[(\d{1,2})\](?![(:])")
BARE_URL = re.compile(r"(?<![<(\[\"'=])(https?://[^\s<>）」』\)]+)")
MD = markdown.Markdown(extensions=["tables", "md_in_html", "sane_lists"])


def md_html(text):
    MD.reset()
    h = MD.convert(text)
    h = CITE.sub(r'<sup class="cite">[\1]</sup>', h)
    # 表は横にはみ出すとき、表だけをすべらせる
    h = h.replace("<table>", '<div class="scroll-x"><table>').replace("</table>", "</table></div>")
    return h


def plain(s):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>|\*\*|\[\d+\]|!\[[^\]]*\]\([^)]*\)", "", s)).strip()


def clean_lines(lines, case_slugs, base_dir=""):
    """note・旧サイト用の原稿を、新しいサイトに載せる形に直す。要確認の節は編集用のメモなので載せない。"""
    out, skip = [], False
    for l in lines:
        if l.startswith("# ") or re.match(r"^（(note|サイト)", l) or "（リンクを入れる）" in l:
            continue
        if l.startswith("## "):
            skip = l[3:].strip().startswith("要確認")
        if skip:
            continue
        l = re.sub(r"\{\{<\s*var\s+([\w.]+)\s*>\}\}", lambda m: var(m.group(1)), l)
        l = re.sub(r"\[([^\]]+)\]（サイト内のページ）", r"\1", l)

        def link(m):
            text, target = m.group(1), m.group(2)
            if target.startswith(("http", "#", "mailto")):
                return m.group(0)
            if target.endswith(".qmd") or ".qmd#" in target:
                path = (Path(base_dir) / target.split("#")[0]).as_posix()
                path = re.sub(r"(^|/)[^/]+/\.\./", r"\1", path)
                slug = Path(path).stem
                if (path.startswith("casebook/") or "/" not in path) and slug in case_slugs:
                    return f"[{text}](../{slug}/)"
                return f"[{text}]({OLD_SITE}{path[:-4]}.html)"
            return m.group(0)
        l = re.sub(r"(?<!!)\[([^\]]+)\]\(([^)\s]+)\)", link, l)
        l = BARE_URL.sub(r"<\1>", l)
        out.append(l)
    return out


# note の原稿の画像の指定「（ここに 名前.png）」「（ここに 名前.png｜URL）」「（ここに図：…）」（2026-12-16 成長の打ち手）。
# 前は fig-1.png の形だけを図にし、ほかは文のまま出ていたので、検索から来た人に編集用の指定と note 用の URL（utm_source=note）が見えていた。
# 図（fig-time.png など名前つきも）は図として出す。note の頭の帯（ban-*）は、サイトでは最初の画面に10問力試しの入口があるので出さない。
# 続きへの案内のカード（link-*）は、行き先をサイトの中の場所に直して（utm を外し、旧サイトの事例はこのサイトの活用事例へ）画像のリンクで出す。
# 画像が無いもの・形の分からないものは出さない（指定の文を読む人に見せない）
NOTE_LINK_ALT = {"link-quiz": "10問力試しを解く", "link-ai": "サットAIに聞く", "link-yt": "動画で見る",
                 "link-case": "関連の活用事例を読む", "link-news": "関連のニュースを読む"}


def note_placeholder(l, folder, dst, case_slugs):
    m = re.fullmatch(r"（ここに\s*([^）]*)）", l.strip())
    if not m:
        return None
    spec = m.group(1).strip()
    fm = re.fullmatch(r"([\w.-]+)\.png(?:\s*[｜|]\s*(\S+))?", spec)
    if not fm:
        return []
    name, url = fm.group(1), (fm.group(2) or "").strip("<>")  # clean_lines が URL を <…> で囲む
    if name.startswith("ban-"):
        return []
    if not url:
        for ext in ("svg", "png"):
            if copy(folder / f"{name}.{ext}", dst + f"{name}.{ext}"):
                return ["", f'<figure><img src="{name}.{ext}" alt="図" loading="lazy"></figure>', ""]
        return []
    if not copy(folder / f"{name}.png", dst + f"{name}.png"):
        return []
    depth = "../" * dst.strip("/").count("/") + "../"
    site = SITE_URL.rstrip("/") + "/"
    if url.startswith(site):
        path, _, frag = url[len(site):].partition("#")
        path = path.split("?")[0]
        href = depth + path + (("#" + frag) if frag else "")
    else:
        cm = re.fullmatch(re.escape(OLD_SITE) + r"casebook/([\w-]+)\.html", url)
        nm = re.fullmatch(re.escape(OLD_SITE) + r"news/([\w-]+)\.html", url)
        if cm and cm.group(1) in case_slugs:
            href = f"{depth}articles/cases/{cm.group(1)}/"
        elif nm and (folder.parent / nm.group(1) / "article.md").exists():
            href = f"{depth}articles/news/{nm.group(1)}/"
        else:
            href = url
    alt = next((v for k, v in NOTE_LINK_ALT.items() if name.startswith(k)), "続きを読む")
    return ["", f'<p class="note-link"><a href="{esc(href)}"><img src="{name}.png" alt="{esc(alt)}" loading="lazy"></a></p>', ""]


def copy(src, dst):
    if src.exists():
        d = OUT / dst
        d.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, d)
        return True
    return False


def videos_index():
    """旧サイトの video/<名前>/youtube.json（投稿済みの記録）から、動画の一覧を作る。"""
    vids = []
    for f in sorted((CONTENT / "video").glob("*/youtube.json")):
        try:
            y = json.loads(f.read_text(encoding="utf-8"))
        except Exception:
            continue
        if y.get("privacy") not in (None, "public") or not y.get("id"):
            continue
        name = f.parent.name
        sc = {}
        try:
            sc = yaml.safe_load((f.parent / "script.yaml").read_text(encoding="utf-8")) or {}
        except Exception:
            pass
        series = sc.get("series", "")
        kind = {"EXAM": "検定対策", "LEARN": "講義", "CASEBOOK": "活用事例", "MARKET": "市場レポート", "CODEX": "解析"}.get(series, "そのほか")
        # 講義（LEARN）は中身が2つに分かれるので、検定の勉強の動画と取り違えないよう分ける（旧サイトの kicker と同じ分け方）
        if kind == "講義":
            kind = "解析の講義" if name.startswith("lecture-codex-") else "使いこなし（農業）" if name.startswith("lecture-agri-") else kind
        thumb = None
        if copy(f.parent / "thumbnail.png", f"videos/img/{name}.png"):
            thumb = f"videos/img/{name}.png"
        vids.append({"name": name, "id": y["id"], "url": y.get("url") or f"https://youtu.be/{y['id']}",
                     "title": y.get("title") or sc.get("title", name), "kind": kind,
                     "lang": "en" if name.endswith("-en") else "ja", "thumb": thumb})
    return vids


def write_step_videos(vids):
    """検定対策の動画（旧サイトの video/exam-chNN-sM。講座の第N章のステップ M をもとに作ったもの）を、学習画面のそのステップに出す（learn/videos.js）。
    動画の無いステップには何も出さない。公開（public）の動画だけ"""
    m = {}
    for v in vids:
        g = re.fullmatch(r"exam-(ch\d\d)-(s\d+)", v["name"])
        if g and v["kind"] == "検定対策":
            m[f"{g[1]}/{g[2]}"] = {"url": v["url"], "title": v["title"]}
    (OUT / "learn" / "videos.js").write_text("window.SDB_VIDEOS = " + json.dumps(m, ensure_ascii=False) + ";\n", encoding="utf-8")


def collect_articles(case_vids):
    arts = []
    note = CONTENT / "note"
    casebook = CONTENT / "casebook"
    case_slugs = {p.stem for p in casebook.glob("*.qmd") if p.stem != "index"}

    # ニュース（時事解説）：note/<日付>-<話題>/article.md
    for folder in sorted(note.glob("20??-??-??-*")):
        src = folder / "article.md"
        if not src.exists():
            continue
        lines = src.read_text(encoding="utf-8").splitlines()
        title = next((l[2:].strip() for l in lines if l.startswith("# ")), folder.name)
        dst = f"articles/news/{folder.name}/"
        body = []
        for l in clean_lines(lines, case_slugs, "note"):
            ph = note_placeholder(l, folder, dst, case_slugs)
            if ph is not None:
                body += ph
                continue
            body.append(l)
        thumb = dst + "thumb.png" if copy(folder / "thumbnail.png", dst + "thumb.png") else None
        text = "\n".join(body).strip()
        first = next((x for x in body if x.strip() and not x.startswith(("#", "<", "-", "|", "（"))), "")
        arts.append({"kind": "news", "label": "ニュース", "slug": folder.name, "url": dst, "title": title,
                     "date": folder.name[:10], "desc": plain(first)[:120], "thumb": thumb, "md": text, "tags": []})

    # 活用事例：casebook/<slug>.qmd（図は figures/usecase-<slug>/）
    for p in sorted(casebook.glob("*.qmd")):
        if p.stem == "index":
            continue
        raw = p.read_text(encoding="utf-8")
        m = re.match(r"^---\n(.*?)\n---\n", raw, re.S)
        fm = yaml.safe_load(m.group(1)) if m else {}
        bodytxt = raw[m.end():] if m else raw
        slug = p.stem
        dst = f"articles/cases/{slug}/"
        lines = []
        for l in clean_lines(bodytxt.splitlines(), case_slugs, "casebook"):
            im = re.match(r'^!\[([^\]]*)\]\(([^)]+)\)(\{[^}]*\})?\s*$', l.strip())
            if im:
                alt, src = im.group(1), im.group(2)
                fsrc = (p.parent / src).resolve()
                if copy(fsrc, dst + fsrc.name):
                    lines += ["", f'<figure><img src="{fsrc.name}" alt="{esc(alt)}" loading="lazy"><figcaption>{esc(alt)}</figcaption></figure>', ""]
                continue
            cm = re.match(r"^:::+\s*\{?\.?(callout[\w-]*)?.*$", l.strip())
            if l.strip().startswith(":::"):
                lines.append('<div class="callout" markdown="1">' if len(l.strip()) > 3 else "</div>")
                lines.append("")
                continue
            l = re.sub(r"\{[#.][^}]*\}", "", l)
            lines.append(l)
        folder = note / f"usecase-{slug}"
        thumb = dst + "thumb.png" if copy(folder / "thumbnail.png", dst + "thumb.png") else None
        cats = fm.get("categories") or []
        arts.append({"kind": "cases", "label": "活用事例", "slug": slug, "url": dst, "title": fm.get("title", slug),
                     "sub": fm.get("subtitle", ""), "date": str(fm.get("date", "")), "desc": plain(str(fm.get("description", "")))[:120],
                     "thumb": thumb, "md": "\n".join(lines).strip(), "tags": [c for c in cats[:1]], "cats": cats, "video": case_vids.get(slug)})

    # 市場レポート：note/report-<テーマ>-<切り口>/full.md（前半だけ。後半は旧サイトの有料版）
    for folder in sorted(note.glob("report-*")):
        src = folder / "full.md"
        if not src.exists():
            continue
        lines = src.read_text(encoding="utf-8").splitlines()
        title = next((l[2:].strip() for l in lines if l.startswith("# ")), folder.name)
        out, pay = [], False
        for l in clean_lines(lines, case_slugs, "note"):
            ph = note_placeholder(l, folder, f"articles/reports/{folder.name[7:]}/", case_slugs)
            if ph is not None:
                out += ph
                continue
            if l.startswith("## ") and "有料" in l:
                out += ['<div class="paybox" markdown="1">', "", f"<b>{esc(l[3:].strip())}</b>", ""]
                pay = True
                continue
            if pay and l.startswith("## "):
                out += ["", "</div>", ""]
                pay = False
            out.append(l)
        if pay:
            out += ["", "</div>"]
        text = "\n".join(out).strip()
        link = re.search(r"landscape/([\w-]+)/([\w-]+)\.html", text)
        d = ""
        if link:
            q = CONTENT / "landscape" / link.group(1) / f"{link.group(2)}.qmd"
            if q.exists():
                mm = re.search(r"^date:\s*(\S+)", q.read_text(encoding="utf-8"), re.M)
                d = mm.group(1) if mm else ""
        dst = f"articles/reports/{folder.name[7:]}/"
        thumb = dst + "thumb.png" if copy(folder / "thumbnail.png", dst + "thumb.png") else None
        first = next((x for x in out if x.strip() and not x.startswith(("#", "<", "-", "|", "（"))), "")
        arts.append({"kind": "reports", "label": "市場レポート", "slug": folder.name[7:], "url": dst, "title": title, "date": d,
                     "desc": plain(first)[:120], "thumb": thumb, "md": text, "tags": []})
    arts.sort(key=lambda a: a["date"], reverse=True)
    return arts


KINDS = [("news", "ニュース", "発表を、発注する側の目で読む解説", ""),
         ("cases", "活用事例", "衛星データを業務で使った事例を、限界と費用まで", "green"),
         ("reports", "市場レポート", "分野ごとの市場と事例の整理（前半を公開）", "gold")]


def acard(a, r):
    tag = {"news": "", "cases": "green", "reports": "gold"}[a["kind"]]
    img = f'<img src="{r}{a["thumb"]}" alt="" loading="lazy">' if a.get("thumb") else ""
    extra = "".join(f'<span class="tag line">{esc(t)}</span>' for t in a.get("tags", []))
    return (f'<a class="acard" href="{r}{a["url"]}"><div class="thumb">{img}</div><div class="ab">'
            f'<div class="meta"><span class="tag {tag}">{a["label"]}</span>{extra}<span>{esc(a["date"])}</span></div>'
            f'<b>{esc(a["title"])}</b><p>{esc(a["desc"])}</p></div></a>')


def quiz_cta(r, lead="6科目から10問。どの章から始めるとよいかが分かります。"):
    """よく来るページの最初の画面に置く「10問力試し」の入口（2026-12-12。金曜の報告の「次に直すこと」：来た人が力試しまで進んでいない）"""
    return (f'<div class="quiz-cta"><div><b>まず10問力試し（約5分・登録なし）</b><span>{esc(lead)}</span></div>'
            f'<a class="btn gold" href="{r}learn/#quiz">解いてみる</a></div>')


# 記事・講座のページから「AI に聞く」（2026-12-14 佐藤さんの依頼）。押すと ai/ に飛び、入力欄の上に「記事『…』について質問する ×」の札が付く。
# 札が付いているあいだ、AI はそのページの内容を先に使って答える（Edge Function ai-chat の about）。右下の小さなボタンは assets/ask-ai.js が出し入れする。
# 新しく記事の種類やページを足したときも、本文の上と下にこの2つ（と fab=True の右下）を置けば同じ動きになる
AI_SPARK = ('<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 4.6L18.5 9.5l-4.7 1.9L12 16l-1.8-4.6L5.5 9.5l4.7-1.9z"/>'
            '<path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>')


def ask_ai(r, url, title, kind="記事", label=None, fab=False):
    from urllib.parse import urlencode
    href = f"{r}ai/?" + urlencode({"about": url, "t": title[:120], "k": kind})
    label = label or f"この{kind}についてサットAIに聞く"
    h = f'<a class="ask-ai" href="{esc(href)}">{AI_SPARK}<span>{esc(label)}</span><span class="go" aria-hidden="true">→</span></a>'
    if fab:
        h += f'<a class="ask-ai-fab" href="{esc(href)}" aria-label="{esc(label)}">{AI_SPARK}<span>サットAI</span></a>'
    return h


def unverified_marks(html, r, slug=""):
    """原稿に【要確認】の印が残っていても、読む人には見せない（2026-12-13 佐藤さんの決定。中身は佐藤さんが確認済み。
    旧サイトの原稿からも印を外し、旧サイトの点検は印を「止める」にした）。前の「※未確認」の印と注記は出さない。"""
    return html.replace("【要確認】", "")


def build_articles(arts, vids):
    by = {k: [a for a in arts if a["kind"] == k] for k, *_ in KINDS}
    inds = market._j(ROOT, "industries.json", {"items": []})["items"]
    ind_arts = market.classify(arts, inds)
    reps = {it["id"]: it for it in market._j(ROOT, "reports.json", {"items": []}).get("items", [])}
    # 記事のページ
    for a in arts:
        path = a["url"] + "index.html"
        r = rel(path)
        kl = dict((k, t) for k, t, *_ in KINDS)[a["kind"]]
        vid = ""
        if a.get("video"):
            v = a["video"]
            vid = f'<div class="aside-box"><h3>{ico("play")} 動画でも見られます</h3><p style="margin:0"><a href="{esc(v["url"])}" target="_blank" rel="noopener">{esc(v["title"])}</a>（YouTube）</p></div>'
        hero = f'<div class="hero-img"><img src="thumb.png" alt=""></div>' if a.get("thumb") else ""
        sub = f'<p style="color:var(--muted);margin:-2px 0 16px">{esc(a["sub"])}</p>' if a.get("sub") else ""
        tag = {"news": "", "cases": "green", "reports": "gold"}[a["kind"]]
        # 業界（market.classify と同じ振り分け）。担当業界の事例を探して来た人が、読み終えたあと業界のページへ戻れるように（2026-12-14 成長の打ち手）
        mine = [i for i in inds if any(x is a for x in ind_arts[i["id"]])]
        same = [x for x in by[a["kind"]] if x is not a and any(any(y is x for y in ind_arts[i["id"]]) for i in mine)]
        related = (same + [x for x in by[a["kind"]] if x is not a and x not in same])[:3]
        rel_h = "同じ業界の新しい記事" if len(same) >= 3 else "同じ種類の新しい記事"
        ind_box = ""
        if mine:
            links = "".join(
                f'<li><a href="{r}articles/industry/{i["id"]}/">{esc(i["name"])}</a>'
                f'<span>活用事例 {sum(1 for x in ind_arts[i["id"]] if x["kind"] == "cases")}件・業界別レポート（{"あり" if reps.get(i["id"], {}).get("ready") else "準備中・できたらお知らせ"}）</span></li>'
                for i in mine)
            ind_box = (f'<div class="aside-box ind-box"><h3>この記事が入っている業界</h3>'
                       f'<p style="margin:0 0 8px;font-size:14px;color:var(--muted)">業界のページで、同じ業界のほかの事例と、業界別レポートを見られます。</p>'
                       f'<ul>{links}</ul></div>')
        body = f"""<div class="narrow article">
<div class="crumbs"><a href="{r}">トップ</a><span>›</span><a href="{r}articles/">市場を読む</a><span>›</span><a href="{r}articles/{a['kind']}/">{kl}</a></div>
<h1>{esc(a['title'])}</h1>{sub}
<div class="ameta"><span class="tag {tag}">{kl}</span>{''.join(f'<span class="tag line">{esc(t)}</span>' for t in a.get('tags', []))}<span>{esc(a['date'])}</span></div>
{ask_ai(r, a['url'], a['title'], kl, 'この記事についてサットAIに聞く')}
{quiz_cta(r, '衛星データの基礎を、検定の6科目から10問で確かめられます。')}
{hero}{vid}
<div class="prose">{unverified_marks(md_html(a['md']), r, a['slug'])}</div>
{ask_ai(r, a['url'], a['title'], kl, 'この記事についてサットAIに聞く', fab=True)}
{ind_box}<div class="aside-box"><h3>検定の対策講座で、基礎から学ぶ</h3><p style="margin:0 0 10px;font-size:14px;color:var(--muted)">衛星データの種類、補正、市場、法律まで。第1〜2章は無料で読めます。</p><a class="btn small" href="{r}courses/sdb/">講座の内容を見る</a></div>
</div>
<section class="sec alt"><div class="wrap"><h2 style="font-size:19px;margin-bottom:16px">{rel_h}</h2><div class="cards">{''.join(acard(x, r) for x in related)}</div></div></section>"""
        pub_page(path, a["title"], a["desc"] or a["title"], body, "articles/", scripts=("assets/ask-ai.js",))
    # 一覧
    def list_page(kind):
        path = "articles/all/index.html" if kind is None else f"articles/{kind}/index.html"
        r = rel(path)
        tabs = f'<a href="{r}articles/all/"{" aria-current=\"page\"" if kind is None else ""}>すべて<span class="n">{len(arts)}</span></a>' + "".join(
            f'<a href="{r}articles/{k}/"{" aria-current=\"page\"" if kind == k else ""}>{t}<span class="n">{len(by[k])}</span></a>' for k, t, *_ in KINDS)
        if kind is None:
            secs = "".join(f"""<div style="margin:0 0 40px"><div class="row between" style="margin-bottom:14px"><h2 style="font-size:20px;margin:0">{t}</h2><span style="color:var(--muted);font-size:13px">{d}</span><a style="margin-left:auto;font-size:14px" href="{r}articles/{k}/">{t}をすべて見る →</a></div>
<div class="cards">{''.join(acard(a, r) for a in by[k][:6])}</div></div>""" for k, t, d, _ in KINDS if by[k])
            title, lead = "記事をすべて", "衛星データにかかわるニュースの解説、活用事例、市場レポート。毎朝更新しています。"
        else:
            t, d = [(t, d) for k, t, d, _ in KINDS if k == kind][0]
            secs = f'<div class="cards">{"".join(acard(a, r) for a in by[kind])}</div>'
            title, lead = t, d
        body = pagehead(title, lead, ((r, "トップ"), (f"{r}articles/", "市場を読む")), "Features") + \
            f'<div class="wrap" style="padding-top:26px;padding-bottom:60px"><nav class="tabs" aria-label="記事の種類">{tabs}</nav>{secs}</div>'
        pub_page(path, title, lead, body, "articles/")
    list_page(None)
    for k, *_ in KINDS:
        list_page(k)
    market.build(sys.modules[__name__], arts, acard)
    # マイページの「お役立ち情報」用に、新しい記事を少しだけ
    latest = [{"t": a["title"], "u": a["url"], "d": a["date"], "k": a["label"], "img": a.get("thumb")} for a in arts[:8]]
    write("assets/articles.js", "// 自動で作る（scripts/build.py）\nwindow.ARTICLES = " + json.dumps(latest, ensure_ascii=False) + ";\n")
    # LINE の記事の配信（scripts/ops/line_articles.py）が読む、記事の一覧（本文は入れない）
    feed = [{"title": a["title"], "url": a["url"], "date": a["date"], "kind": a["kind"], "label": a["label"],
             "desc": a.get("desc", ""), "tags": a.get("cats") or a.get("tags") or []} for a in arts]
    write("assets/articles-feed.json", json.dumps({"articles": feed}, ensure_ascii=False))


def build_videos(vids):
    path = "videos/index.html"
    r = rel(path)
    # 検定対策（講座の第1章のステップの動画）を先に。メインの読者（検定を受ける人）がまず探すもの
    kinds = ["検定対策", "活用事例", "使いこなし（農業）", "解析の講義", "講義", "市場レポート", "解析"]
    # タブごとの一言（どの講座・何の役に立つか）。検定の勉強に使えるのは「検定対策」だけと分かるように
    notes = {"all": "検定の勉強には「検定対策」を。ほかは、仕事で衛星データを使う・解析する人向けの実務の動画で、検定対策講座の章とは対応していません。",
             "検定対策": "サテライトデータビジネス検定 対策講座の第1章の主なステップを解説します。動画のあるステップは、学習画面からも開けます。",
             "活用事例": "国内外で衛星データが実際にどう使われたかを、1本1事例で紹介します。担当業界の事例を探すときに。",
             "使いこなし（農業）": "農業で衛星サービスを選び、使いこなすための実務の講義です（営農指導・自治体の仕様書・費用対効果など）。",
             "解析の講義": "衛星データを自分で解析する人向けの講義です（Sentinel-1・2 の指標、変化検出、AI に任せるときの確かめ方など）。",
             "en": "English videos on satellite data use cases and market reports."}
    order = {k: i for i, k in enumerate(kinds)}
    nat = lambda s: [int(x) if x.isdigit() else x for x in re.split(r"(\d+)", s)]   # 2-6 を 2-10 より先に
    ja = sorted([v for v in vids if v["lang"] == "ja"], key=lambda v: (order.get(v["kind"], 9), nat(v["name"])))
    en = sorted([v for v in vids if v["lang"] == "en"], key=lambda v: (order.get(v["kind"], 9), v["name"]))

    def vcard(v):
        img = f'<img src="{r}{v["thumb"]}" alt="" loading="lazy">' if v.get("thumb") else ""
        return (f'<a class="vcard" data-k="{v["kind"]}" data-l="{v["lang"]}" href="{esc(v["url"])}" target="_blank" rel="noopener"><div class="vt">{img}</div>'
                f'<div class="vb"><span><span class="tag {"gold" if v["kind"] == "市場レポート" else "green" if v["kind"] == "活用事例" else ""}">{v["kind"]}</span>'
                f'{" <span class=\"tag gray\">English</span>" if v["lang"] == "en" else ""}</span><b>{esc(v["title"])}</b></div></a>')
    tabs = '<button type="button" aria-selected="true" data-f="all">すべて<span class="n">' + str(len(vids)) + "</span></button>" + "".join(
        f'<button type="button" aria-selected="false" data-f="{k}">{k}<span class="n">{sum(1 for v in ja if v["kind"] == k)}</span></button>' for k in kinds if any(v["kind"] == k for v in ja)) + \
        f'<button type="button" aria-selected="false" data-f="en">English<span class="n">{len(en)}</span></button>'
    body = pagehead("動画", "検定対策講座の解説、活用事例、実務の講義を動画で。YouTube で見られます（リンクを押すと YouTube が開きます）。", ((r, "トップ"),), "Videos") + f"""
<div class="wrap" style="padding-top:26px;padding-bottom:60px"><nav class="tabs" id="vtabs" aria-label="動画の種類">{tabs}</nav>
<p class="note" id="vnote" style="margin:12px 0 4px">{esc(notes["all"])}</p>
<div class="vgrid" id="vgrid">{''.join(vcard(v) for v in ja + en)}</div></div>
<script>
const VNOTES = {json.dumps(notes, ensure_ascii=False)};
document.querySelectorAll('#vtabs button').forEach(b => b.onclick = () => {{
  document.querySelectorAll('#vtabs button').forEach(x => x.setAttribute('aria-selected', x === b));
  const f = b.dataset.f;
  document.getElementById('vnote').textContent = VNOTES[f] || '';
  document.querySelectorAll('#vgrid .vcard').forEach(c => c.hidden = !(f === 'all' || (f === 'en' ? c.dataset.l === 'en' : c.dataset.k === f && c.dataset.l === 'ja')));
}});
</script>"""
    pub_page(path, "動画", "サテライトデータビジネス検定の対策講座（第1章）の解説動画と、衛星データの講義・活用事例の動画の一覧。", body, "videos/")


# ---------------------------------------------------------------- 公開側の固定ページ
def counts(o):
    chs = [c for c in o["chapters"] if c.get("steps")]
    checks = sum(s["checks"] for c in chs for s in c["steps"])
    tests = sum(c["testCount"] for c in chs)
    mocks = sum(m["count"] for c in o["chapters"] for m in c.get("mocks", []))
    steps = sum(1 for c in chs for s in c["steps"] if s["kind"] != "test")
    minutes = sum(s["min"] for c in chs for s in c["steps"])
    return {"chapters": len(chs), "questions": checks + tests + mocks, "checks": checks, "tests": tests, "mocks": mocks,
            "steps": steps, "hours": round(minutes / 60), "glossary": len(o["glossary"])}


def audio_chapters():
    """音声解説のある章の番号（course/course.js の章に audio: があるもの）"""
    js = (ROOT / "course" / "course.js").read_text(encoding="utf-8")
    return [int(m.group(1)) for m in re.finditer(r'\{ id: "ch\d+", no: (\d+),[^\n]*\baudio: "', js)]


# 会員プラン（2026-12-15 佐藤さんの決定：個人向けは月額1,480円の1つで全部見放題。トップには「月額1,480円で見放題！」と大きく出す）
# 中身は assets/my.js の PLAN_INCLUDES とそろえる
PLAN_PRICE = 1480
PLAN_INCLUDES = ["検定対策講座", "ビジネス活用講座", "解析エンジニア講座", "観測・測位・通信・気象・衛星開発・宇宙輸送・データセンター衛星の講座", "業界別レポート", "PDF版", "サットAI", "衛星データの要件の相談", "サットSPACE"]


def plan_volume():
    """会員プランで読める量（会員の範囲だけ）。my/plan/ の「次のすべてが使えます」の各行に添える（assets/plan-volume.js）。
    数は目次の控え・講座の目次から数える。時間は目次に目安があるものだけ（ビジネス活用講座は目安が無いので時間を書かない）"""
    def cjs(path):
        t = (ROOT / path).read_text(encoding="utf-8")
        return json.loads(t[t.index("{"):t.rindex("}") + 1])
    def hm(m):
        h = m / 60
        return f"約{round(h)}時間" if h >= 2 else f"約{m}分"
    items, total_steps, total_min = [], 0, 0
    # 検定対策講座：第3〜11章と模擬試験（outline-paid.json）
    o = json.loads((ROOT / "course" / "outline-paid.json").read_text(encoding="utf-8"))
    chs = [v for k, v in o.items() if k.startswith("ch")]
    mocks = [v for k, v in o.items() if k.startswith("mock")]
    st = sum(len(v.get("steps", [])) for v in chs)
    mn = sum(x.get("min", 0) for v in chs for x in v.get("steps", []))
    tq = sum(v.get("testCount") or 0 for v in chs)
    mq = sum(v.get("count") or 0 for v in mocks)
    mm = sum(v.get("minutes") or 0 for v in mocks)
    items.append(f"{len(chs)}章・{st}ステップ（読む目安 {hm(mn)}）、章末テスト{tq}問、模擬試験{len(mocks)}回・{mq}問")
    total_steps += st; total_min += mn + mm
    # ビジネス活用講座：第2〜12章（目次に時間の目安が無い）
    c = cjs("course/certs/marketer/course.js")
    pc = [ch for ch in c["chapters"] if ch.get("paid")]
    st = sum(len(ch.get("sections", [])) for ch in pc)
    items.append(f"{len(pc)}章・{st}節（実務演習・章末問題つき）")
    total_steps += st
    # 解析エンジニア講座：第2〜6回（各回の「約N分」）
    c = cjs("course/certs/analysis/course.js")
    pc = [ch for ch in c["chapters"] if ch.get("paid")]
    mn = sum(int(re.search(r"約(\d+)分", ch.get("time", "")).group(1)) for ch in pc if re.search(r"約(\d+)分", ch.get("time", "")))
    st = sum(len(ch.get("sections", [])) for ch in pc)
    items.append(f"{len(pc)}回・{st}節（解説と演習の目安 {hm(mn)}）")
    total_steps += st; total_min += mn
    # 分野の講座：各講座の第2章から（course.json の chapters の time）
    n_c = n_ch = st = mn = 0
    for f in sorted((ROOT / "course" / "fields").glob("*/course.json")):
        if not (f.parent / "ch01.json").exists():
            continue
        cj = json.loads(f.read_text(encoding="utf-8"))
        n_c += 1
        for ch in cj.get("chapters", [])[1:]:
            n_ch += 1
            st += len(ch.get("sections", []))
            m = re.search(r"約(\d+)分", ch.get("time", ""))
            mn += int(m.group(1)) if m else 0
    items.append(f"{n_c}講座・{n_ch}章・{st}節（目安 {hm(mn)}）")
    # 分野の講座の名前（my/plan/ の「含むもの」と「無料の範囲」に使う。講座を足すと自動で増える。2026-12-17 成長の打ち手）
    field_names = [c["title"].removesuffix("講座") for c in _FIELD_COURSES.values()]
    total_steps += st; total_min += mn
    # 業界別レポート：いま読める業界の数
    reps = json.loads((ROOT / "data" / "reports.json").read_text(encoding="utf-8")).get("items", [])
    items.append(f"いま読めるのは{sum(1 for x in reps if x.get('ready'))}業界（準備中の業界は予約できます）")
    items += ["", ""]
    total = (f"会員の範囲は、合わせて{total_steps}のステップ・節です。時間の目安がある講座だけで{hm(total_min)}分あります"
             "（ビジネス活用講座は目安が無いため含めていません）。")
    return {"items": items, "total": total, "fields": "・".join(field_names), "fieldCount": len(field_names)}


# トップの最初の画面の「何をする所か」の一文と、3つの入口（2026-12-17 佐藤さんの決定。
# 「お客さんは Satellite to Decision が何をしているのか、すぐわかるかな？」から）。
# 入口の中のタブは、それぞれのページへのリンク（オレンジの枠）
HERO_WHAT = "衛星を軸に、キャリアや企業の判断に使えるようにするための講座・AI・相談の場所です"
HERO_DOORS = [
    ("ひとりで学ぶ", "第1章は無料、ログインなしで読めます", "courses/", "講座を選ぶ", [
        ("検定対策講座", "courses/sdb/"), ("ビジネス活用講座", "courses/marketer/"),
        ("解析エンジニア講座", "courses/analysis/"), ("分野の講座", "courses/#fields"),
        ("業界別レポート", "reports/"), ("仕事入門（無料）", "learn/career/")]),
    ("会社・チームで使う", "内容と人数に合わせてお見積もり", "business/", "法人の方へ", [
        ("チームライセンス", "business/#g2"), ("法人研修", "business/#g2"), ("社内勉強会", "business/#g2"),
        ("説明用スライド", "business/#g1"), ("団体受験", "business/?plan=learn&item=exam_marketer#quote"), ("要件の相談（RFI・RFP）", "business/#rfp")]),
    ("サットAIに聞く", "講座と記事をもとに、出典つきで答えます", "ai/", "聞いてみる", [
        ("学習コーチ", "ai/?mode=study"), ("キャリア相談", "ai/?mode=career"), ("衛星・データ選び", "ai/?mode=select"),
        ("活用事例さがし", "ai/?mode=cases"), ("PoC設計", "ai/?mode=poc")]),
]


def hero_doors(r=""):
    out = []
    for i, (h, sub, url, go, tabs) in enumerate(HERO_DOORS):
        t = "".join(f'<li><a href="{r}{u}">{esc(x)}</a></li>' for x, u in tabs)
        out.append(f'<li class="b-door{" ai" if i == 2 else ""}"><a class="b-door-h" href="{r}{url}"><b>{esc(h)}</b><small>{esc(sub)}</small></a>'
                   f'<ul class="b-door-tabs">{t}</ul><a class="b-door-go" href="{r}{url}">{esc(go)} →</a></li>')
    return f'<ul class="b-doors">{"".join(out)}</ul>'


def plan_banner(r="", hero=False):
    """「月額1,480円で全講座見放題」の帯。hero=True はトップの最初の画面の大きな版"""
    items = "".join(f"<li>{x}</li>" for x in PLAN_INCLUDES)
    if hero:
        return (f'<div class="b-price"><p class="b-price-main">月額<b>{PLAN_PRICE:,}</b>円で<em>見放題！</em></p>'
                f'<p class="b-price-sub">税込・いつでも解約できます。独自資格の受験料（1,000円）だけ別です。</p></div>')
    return (f'<a class="plan-banner" href="{r}my/plan/"><span class="pb-main">月額<b>{PLAN_PRICE:,}</b>円で<em>全講座見放題</em></span>'
            f'<ul>{items}</ul><span class="pb-go">会員プランを見る →</span></a>')


def audio_badge(o=None, r="", small=False, extra=""):
    """音声解説のワッペン（講座系のページに貼る）。音声のある章だけを書く。無ければ出さない"""
    nos = audio_chapters()
    if not nos:
        return ""
    which = "・".join(f"第{n}章" for n in nos)
    cls = ("audio-badge small" if small else "audio-badge") + (f" {extra}" if extra else "")
    return (f'<a class="{cls}" href="{r}learn/#ch{nos[0]:02d}" title="{which}は、各ステップの本文を音声でも聞けます">'
            '<span class="ab-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="3" y="13" width="4" height="7" rx="1.5"/><rect x="17" y="13" width="4" height="7" rx="1.5"/></svg></span>'
            f'<span class="ab-txt"><b>音声版解説あり</b><span>移動中も耳で楽々</span><small>{which}・1ステップ約3〜4分</small></span></a>')


def hero_card():
    segs = "".join(f'<i class="{c}"></i>' for c in ["d", "d", "d", "c", "", "", "", "", "", "t"])
    return f"""<div class="hero-card" aria-hidden="true">
  <div class="hc-bar"><span>第5章 衛星データの種類と特性</span><b>連続 4日</b></div>
  <div class="hc-segs">{segs}</div>
  <div class="hc-body"><div class="hc-step">STEP 4 / 10　理解チェック</div>
  <div class="hc-q">梅雨の時期に、浸水の範囲を翌朝までに把握したい。最初に検討する衛星データは？</div>
  <div class="hc-ch"><span class="k">A</span>分解能の細かい光学衛星の画像</div>
  <div class="hc-ch ok"><span class="k">B</span>SAR衛星の画像</div>
  <div class="hc-fb"><b>正解です</b>　SARは自分で電波を出すので、雲や夜に左右されにくい。</div></div>
</div>"""


def career_page(o, n):
    """宇宙業界への転職を考えている人（発信の読者②）の入口。事実は講座の章と用語集にあるものだけ。
    「転職できる」「年収が上がる」などの約束はしない（検定は、業界の基礎を学んだことを示す材料の1つ、まで）。"""
    path = "career/index.html"; r = rel(path)
    gl = {g["term"]: g for g in o["glossary"]}
    ch = {c["id"]: c for c in o["chapters"]}

    def term(t):
        g = gl.get(t)
        if not g:
            return ""
        c = ch.get(g["ch"], {})
        lock = '<span class="lock-tag" title="会員プランで読める章です">会員</span>' if c.get("paid") else ""
        return f'<tr><th>{esc(t)}</th><td>{esc(g["summary"])}</td><td style="white-space:nowrap"><a href="{r}learn/#{g["ch"]}">第{c.get("no", "")}章</a>{lock}</td></tr>'
    jobs = [("衛星をつくる・打ち上げる", "衛星の設計・組み立て・試験、打ち上げ、地上局の運用。宇宙ビジネスの流れの上流です。", ["衛星製造", "打ち上げサービス", "地上局"], "第3章・第8章"),
            ("衛星データを売る・届ける", "撮影の受け付け（新規撮像）、過去の画像（アーカイブ）の販売、データを探して買える窓口（プラットフォーム）の運営。営業や事業開発の経験が生きやすい仕事です。", ["新規撮像", "アーカイブデータ", "衛星データプラットフォーム", "ライセンス"], "第9章・第11章"),
            ("衛星データを解析し、サービスにする", "前処理と解析で、浸水の範囲や農地の状況などの情報に変え、使う人の業務に合わせて届けます。", ["光学センサ", "SARセンサ", "処理レベル"], "第4〜7章"),
            ("衛星データを使う側", "保険、インフラ、農業、官公庁など。宇宙の会社でなくても、衛星データの調達や活用の担当として宇宙の仕事に関わります。", ["空間分解能", "時間分解能(回帰日数)"], "第2章・第7章")]
    rows = "".join(f'<h3>{h}</h3><p>{d}<br><span style="font-size:13.5px;color:var(--muted)">この講座では {where}。</span></p>' for h, d, _, where in jobs)
    words = "".join(term(t) for _, _, ts, _ in jobs for t in ts)
    body = pagehead("宇宙業界で働きたい方へ", "社内研修の外でも、学ぶ順番はここにある。宇宙産業への転職を考えている方のための自習の道筋です。業界にどんな仕事があり、最初に何を知っておくとよいかを、検定対策講座の章とあわせてまとめました。", ((r, "トップ"),), "Career") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px"><div class="prose">
<h2>こんなことで迷っていませんか</h2>
<ul><li>宇宙業界は高度な技術が要りそうで、自分には関係ないと思っている</li><li>自分の経験が通用するのか、判断がつかない</li><li>宇宙業界の求人を、どこで、どんな言葉で探せばよいか分からない</li><li>求人を読んでも、どんな人が求められているのかよく分からない</li><li>業界の全体像と、自分が入れそうな場所が見えない</li></ul>
<p>このページは、そうした迷いを整理するための入口です。</p>
<div class="callout"><p><b>無料のミニ講座「<a href="{r}career/intro/">宇宙業界の仕事入門</a>」</b>では、業界の地図、仕事の種類、今の経験との対応、できないこと、学ぶ順番、学んだことの示し方を、練習問題つきの6ステップで（1ステップ10分前後）。</p></div>
<h2>宇宙業界には、どんな仕事があるか</h2>
<p>宇宙業界というとロケットや衛星をつくる技術者を思い浮かべがちですが、衛星データを売る・届ける・使う仕事も大きな部分です。営業、企画、事業開発、調達など、今の仕事の経験がそのまま生きる職種もあります。この講座の第8章「宇宙産業の構造と市場」では、業界全体の流れを学びます。</p>
{rows}
<h2 id="skills">今の経験は、どの仕事に当たるか</h2>
<p>今の経験と、それに近い衛星データの仕事、足しておきたい講座の章を、目安として並べました（会社や職種によって、仕事の中身も求められることも違います）。</p>
<div class="scroll-x"><table><thead><tr><th>今の経験</th><th>近い衛星データの仕事</th><th>足しておきたい知識</th></tr></thead><tbody>
<tr><th>法人営業</th><td>衛星データ・解析サービスの営業（新規撮像やアーカイブの提案、見積り）</td><td>データの種類と選び方（第5章）、価格の決まり方（第9章）、調達とライセンス（第11章）</td></tr>
<tr><th>企画・事業開発</th><td>新しい用途の事業づくり、提携先との実証の企画</td><td>社会への価値と活用の事例（第7章）、産業の構造と市場（第8章）、ビジネスモデル（第9章）</td></tr>
<tr><th>データ分析・GIS</th><td>解析、成果物づくり、顧客の業務に合わせた分析</td><td>センサの原理（第4章）、前処理と制約（第6章）</td></tr>
<tr><th>コンサル・調査</th><td>顧客の課題の整理、衛星データを使うかどうかの判断の支援</td><td>活用の事例と限界（第6〜7章）、調達（第11章）</td></tr>
<tr><th>法務・調達・購買</th><td>契約、ライセンス、国の制度への対応</td><td>宇宙と衛星データの法律（第10章）、調達とライセンス（第11章）</td></tr>
<tr><th>エンジニア（機械・電気・ソフト）</th><td>衛星や地上局の開発・運用、データの処理の仕組み</td><td>衛星のしくみ・開発・運用（第3章）、軌道（第2章）</td></tr>
</tbody></table></div>
<p>面接では、「宇宙が好き」に加えて、「どのデータで、誰の、どんな課題を解きたいか」を今の経験の言葉で言えると伝わりやすくなります。上の表の言葉を使って、1文で言ってみてください。</p>
<h2 id="jobs">求人の探し方</h2>
<p>「宇宙」という言葉だけで求人を探すと、衛星データの仕事の一部しか見えません。上の「衛星データを使う側」のように、保険、インフラ、農業、官公庁などの側にも、衛星データを扱う仕事があるためです。探すときは、次の3つを組み合わせてみてください。</p>
<ul><li><b>仕事の言葉で探す</b><br>「宇宙」に加えて、「衛星データ」「リモートセンシング」「地球観測」「SAR」などの言葉でも探します。「リモートセンシング」「地球観測衛星」「SARセンサ」の意味は、<a href="{r}learn/#glossary">用語集</a>（無料）で確かめられます。</li>
<li><b>流れのどこにいる会社かを見て、採用ページを直接見る</b><br>「つくる・打ち上げる」「売る・届ける」「解析する」「使う」のどこにいる会社かの見当をつけてから、各社の採用ページを見ます。宇宙機関や研究機関の募集も、各機関のページで確かめてください。</li>
<li><b>求人票は「誰を相手に、何を決める仕事か」で読む</b><br>仕事の名前より、相手と決めることを見ると、今の経験が生きるかを判断しやすくなります（<a href="{r}career/intro/">仕事入門</a>のステップ2・3）。</li></ul>
<p style="font-size:13.5px;color:var(--muted)">この講座は、特定の会社や求人サービスを勧めるものではありません。</p>
<h2>最初に知っておきたい言葉</h2>
<p>衛星データの仕事で基本になる言葉です。意味は講座の用語集（全{n['glossary']}語。<a href="{r}learn/#glossary">用語集</a>は無料）のとおりです。「会員」の印の章は会員プランで読めます。無料で読めるのは第1〜2章です。</p>
<div class="scroll-x"><table><thead><tr><th>言葉</th><th>意味</th><th>講座</th></tr></thead><tbody>{words}</tbody></table></div>
<h2>サテライトデータビジネス検定は、転職の武器になるか</h2>
<p>検定の6科目は、宇宙開発の歴史から、衛星のしくみ、データの種類と前処理、活用の事例、産業の構造と価格、法律と調達まで、衛星データの仕事の基礎をひと通り含んでいます。受検資格はありません。</p>
<p>合格は、未経験の分野の基礎を体系立てて学んだことを示す<b>材料の1つ</b>になります。ただし、合格だけで採用が決まるものではありません。学んだ言葉で、志望する会社の事業や、今の仕事の経験がどう生きるかを自分で説明できることが大切です。講座の各章は、その説明の土台になるように作っています。</p>
<h2>始め方</h2>
<ol><li>無料の<a href="{r}career/intro/">宇宙業界の仕事入門</a>（6ステップ）で、業界の地図と自分の位置をつかむ</li>
<li><a href="{r}learn/#quiz">10問力試し</a>（無料・約5分）で、今の力と、どの章から始めるとよいかを確かめる</li>
<li>無料の<a href="{r}learn/#ch01">第1章「宇宙開発の歴史と今のトレンド」</a>と第2章「人工衛星の種類と軌道」を読む</li>
<li>続きの第3〜11章と模擬試験は<a href="{r}my/plan/">会員プラン</a>（月額1,480円・税込。ほかの講座・業界別レポート・PDF版・サットAIも見放題）で</li></ol>
<p>新しい記事を受け取りたい方は、<a href="{LINE_URL}" target="_blank" rel="noopener" data-line="career">LINE の公式アカウント</a>（無料）もどうぞ。火曜と金曜の朝に記事が届き、LINE のトークでサットAIに衛星や講座のことを質問することもできます。試験の日程と申し込みは、<a href="{r}exam/">試験情報と勉強法</a>と<a href="{OFFICIAL}" target="_blank" rel="noopener">検定の公式サイト</a>でご確認ください。</p>
<p style="font-size:13px;color:var(--muted)">この講座は、合格や転職の結果を保証するものではありません。特定の会社への就職をあっせんするものでもありません。</p>
</div><p style="margin-top:28px"><a class="btn gold" href="{r}learn/#quiz">まず10問力試し（無料）</a></p></div>"""
    pub_page(path, "宇宙業界に転職したい方へ　自習の道筋", "宇宙業界 転職を考えている方へ。社内研修の外でも、学ぶ順番はここにある。無料のミニ講座「宇宙業界の仕事入門」、宇宙ビジネスの仕事の種類、今の経験（営業・企画・データ分析など）と仕事の対応表、求人の探し方、最初に知っておきたい言葉、サテライトデータビジネス検定の勉強をどう生かすか。", body, "courses/")


# 用語集の言葉に、検定対策講座の章のほかの読み先を足す（2026-12-18 成長の打ち手）。
# 検索で「宇宙活動法 改正」を調べた人に、改正の中身を学べる講座と、無料で読める一次資料への道を出す。
GL_MORE = {
    "宇宙活動法": (
        ("courses/space-transport/", "2026年の改正（衛星を載せない試験の打ち上げ、衛星ではない物体、落ちたときの賠償）は、宇宙輸送の技術とビジネス講座の第4章で学べます（会員。第1章は無料）"),
        ("https://www.cao.go.jp/houan/pdf/221/221_2gaiyou.pdf", "改正の法律案の概要（内閣府、一次資料。2026年6月に成立）"),
    ),
}


def glossary_page(o, n):
    """glossary/：用語集を、検索エンジンにも読める普通のページにする（2026-12-14 成長の打ち手）。
    学習画面の用語集（learn/#glossary）は JS で描くので、検索からは中身が見えない。言葉と一言の説明は course/glossary.js のまま。
    会員の章の言葉は、説明だけを出し（用語集は無料の範囲）、本文へのリンクには「会員」の印を付ける"""
    path = "glossary/index.html"; r = rel(path)
    ch = {c["id"]: c for c in o["chapters"]}
    groups = {}
    for g in o["glossary"]:
        groups.setdefault(g["ch"], []).append(g)
    secs, toc = [], []
    for cid in [c["id"] for c in o["chapters"] if c["id"] in groups]:
        c = ch[cid]
        lock = '<span class="lock-tag" title="会員プランで読める章です">会員</span>' if c.get("paid") else '<span class="lock-tag" style="background:#e8f3ea;color:#1d6b35">無料</span>'
        rows = "".join(
            f'<div class="gl-item" style="padding:12px 0;border-bottom:1px solid #e3e8ef"><b style="font-size:17px">{esc(g["term"])}</b>'
            f'<p style="margin:4px 0 2px">{esc(g["summary"])}</p>'
            f'<a style="font-size:13.5px" href="{r}learn/#{cid}{"/" + g["step"] if g.get("step") else ""}">第{c["no"]}章の本文で読む{"（会員）" if c.get("paid") else "（無料）"}</a>'
            + "".join(f'<br><a style="font-size:13.5px" href="{u if u.startswith("http") else r + u}"{" target=\"_blank\" rel=\"noopener\"" if u.startswith("http") else ""}>{esc(t)}</a>' for u, t in GL_MORE.get(g["term"], ()))
            + '</div>'
            for g in groups[cid])
        toc.append(f'<li><a href="#g-{cid}">第{c["no"]}章 {esc(c["title"])}</a>（{len(groups[cid])}語）</li>')
        secs.append(f'<h2 id="g-{cid}" style="font-size:20px;margin:34px 0 8px">第{c["no"]}章 {esc(c["title"])} {lock}</h2>'
                    f'<div>{rows}</div>')
    ld = {"@context": "https://schema.org", "@type": "DefinedTermSet", "name": "衛星データビジネスの用語集",
          "hasDefinedTerm": [{"@type": "DefinedTerm", "name": g["term"], "description": g["summary"]} for g in o["glossary"]]}
    head_ld = '<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False).replace("</", "<\\/") + "</script>\n"
    # 分野の講座（観測・測位・通信・気象）の言葉は、各講座の紹介のページ（#words）にある。ここからは入口だけ（2026-12-15 成長の打ち手）
    fl = [(c, len(fields.glossary(c))) for c in _FIELD_COURSES.values()]
    fl = [(c, k) for c, k in fl if k]
    field_words = (f'<h2 id="g-fields" style="font-size:20px;margin:34px 0 8px">分野の講座の言葉（観測・測位・通信・気象・分野をまたぐ）</h2>'
                   f'<p>みちびき・CLAS・静止衛星・数値予報など、分野の講座で出てくる言葉は、各講座の紹介のページに一言の説明つきでまとめています（第1章の言葉。無料）。</p><ul>'
                   + "".join(f'<li><a href="{r}courses/{c["id"]}/#words">{esc(c["title"])}</a>（{k}語）</li>' for c, k in fl) + "</ul>") if fl else ""
    body = pagehead("衛星データビジネスの用語集", f"サテライトデータビジネス検定のシラバスの6科目に沿った当講座の章から、主な言葉{len(o['glossary'])}語を章の順にまとめました。一言の説明と、講座の本文の場所つき。用語集は無料です。",
                    ((r, "トップ"), (f"{r}courses/sdb/", "検定対策講座")), "Glossary") + f"""
<div class="narrow" style="padding-top:24px;padding-bottom:60px"><div class="prose">
<p>説明は、講座の本文の言葉にそろえています。「無料」の章（第1〜2章）は、ログインなしで本文まで読めます。「会員」の章の本文は会員プランで読めます。言葉を覚えるなら、<a href="{r}learn/#cards/s1">暗記カード</a>（科目1・2は登録なしで使えます）もどうぞ。</p>
<ul>{"".join(toc)}{'<li><a href="#g-fields">分野の講座の言葉（観測・測位・通信・気象・分野をまたぐ）</a></li>' if field_words else ""}</ul>
{"".join(secs)}
{field_words}
<h2>次の一歩</h2>
<p>どの言葉があいまいかを確かめるなら、<a href="{r}learn/#quiz">10問力試し</a>（無料・約5分・登録なし）が早道です。結果から、どの章から読むとよいかが分かります。</p>
</div><p style="margin-top:28px"><a class="btn gold" href="{r}learn/#quiz">まず10問力試し（無料）</a>　<a class="btn" href="{r}learn/#ch01">無料の第1章から読む</a></p></div>"""
    pub_page(path, "衛星データビジネスの用語集｜サテライトデータビジネス検定 対策講座",
             f"サテライトデータビジネス検定の勉強で出てくる衛星データの主な言葉{len(o['glossary'])}語（回帰日数、SAR、処理レベル、ライセンスなど）を、講座の章の順に一言で説明。無料。",
             body, "courses/", extra_head=head_ld)


def build_public(o, arts, vids):
    n = counts(o)
    learn_top(o)
    lab_top()

    # 講座紹介（検定対策講座）
    path = "courses/sdb/index.html"; r = rel(path)
    rows = []
    for s in o["subjects"]:
        chs = [c for c in o["chapters"] if c.get("subject") == s["no"]]
        rows.append(f'<h3 style="margin:28px 0 10px;font-size:16px"><span class="tag">科目{s["no"]}</span>　{esc(s["title"])}</h3>')
        for c in chs:
            st = c.get("steps", [])
            mins = sum(x["min"] for x in st)
            rows.append(f"""<details class="panel" style="margin-bottom:8px"><summary style="cursor:pointer;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><b style="flex:1;min-width:220px">第{c['no']}章　{esc(c['title'])}{'<span class="lock-tag">会員</span>' if c.get('paid') else '<span class="free-tag">無料</span>'}</b>
<span style="font-size:12.5px;color:var(--muted)">{len([x for x in st if x['kind'] != 'test'])}ステップ・章末テスト{c.get('testCount', 0)}問・約{mins}分</span>{ico('chev')}</summary>
<ol style="margin:10px 0 4px;font-size:14px">{''.join(f'<li>{esc(x)}</li>' for x in c['sections'])}</ol>
<p style="margin:6px 0 0"><a href="{r}learn/#{c['id']}">この章を開く →</a></p></details>""")
    mocks = [m for c in o["chapters"] for m in c.get("mocks", [])]
    pace = study_time.sdb(o)
    body = pagehead(COURSE_NAME, "検定のシラバスの6科目を、11章の練習問題と予想問題（模擬試験2回）で学ぶ対策講座です。第1〜2章は無料、第3章からは会員プランです。",
                    ((r, "トップ"), (f"{r}courses/", "学ぶ")), "Course", team=True) + f"""
<div class="wrap" style="padding-top:30px;padding-bottom:60px">
<div class="m-cols wide-side">
<div>
{study_time.panel(pace, esc)}
{quiz_cta(r)}
{audio_badge(o, r, extra="sp-only")}
<p class="sp-cta"><a class="btn gold" href="{r}my/plan/">会員プランに申し込む</a><a class="btn line" href="{r}learn/#ch01">無料の第1章から</a></p>
<h2 style="font-size:20px;margin:26px 0 4px">学び方</h2>
<ol class="steps-h" style="margin-top:16px"><li><b>10問力試し</b><span>6科目から10問。どの章から始めるとよいかが分かります</span></li><li><b>章を読む</b><span>1ステップ約5分。本文のあとに理解チェック</span></li><li><b>章末テスト</b><span>章ごとの練習問題（4択で10問）。7割を目安に</span></li><li><b>模擬試験</b><span>本番の形式に合わせた予想問題。50問・60分を2回。弱い章に戻ります</span></li></ol>
<h2 style="font-size:20px;margin:34px 0 4px">場面ごとの学ぶ順番</h2><p style="margin:0 0 14px;color:var(--muted);font-size:14px">章はシラバスの順ですが、どこから読んでもかまいません。</p>
{scene_routes(r)}
<h2 style="font-size:20px;margin:34px 0 0">章の一覧</h2>
{''.join(rows)}
<h3 id="mock" style="margin:28px 0 10px;font-size:16px"><span class="tag gold">総仕上げ</span>　模擬試験</h3>
{''.join(f'<div class="panel" style="margin-bottom:8px"><b>{esc(m["title"])}</b><span class="lock-tag">会員</span>　<span style="font-size:13px;color:var(--muted)">{m["count"]}問・{m["minutes"]}分</span></div>' for m in mocks)}
<div class="panel plan-cta" id="apply"><h3 style="margin:0 0 6px;font-size:17px">第3〜11章と模擬試験2回は、月額1,480円の会員プランで</h3>
<p style="margin:0 0 12px;font-size:14px">月額1,480円（税込）で、この講座のほか、ビジネス活用講座・解析エンジニア講座・業界別レポート・PDF版・サットAIも見放題です。いつでも解約できます。第1〜2章と10問力試しは、登録なしで無料です。</p>
<p class="plan-cta-btns"><a class="btn gold" href="{r}my/plan/">会員プランに申し込む</a><a class="btn line" href="{r}learn/#ch01">先に無料の第1章を読む</a></p></div>

<p style="margin:26px 0 0;font-size:12.5px;color:var(--muted)">最新の試験日程・出題範囲は<a href="{OFFICIAL}" target="_blank" rel="noopener">検定の公式サイト</a>でご確認ください。</p>
</div>
<div><div class="panel" style="position:sticky;top:84px"><h2 style="font-size:16px">この講座の中身</h2>
<dl class="kv"><dt>章</dt><dd>{n['chapters']}章（{n['steps']}ステップ）</dd><dt>問題</dt><dd>{n['questions']}問（予想問題・練習問題）</dd><dt></dt><dd style="font-size:12.5px;color:var(--muted)">練習問題は理解チェック {n['checks']}・章末テスト {n['tests']}、予想問題は模擬試験 {n['mocks']}<br>検定の過去問は公表されていないため、シラバスにそってこの講座が作った4択です（<a href="{r}exam/#kakomon">過去問について</a>）</dd><dt>学習の目安</dt><dd>{study_time.short(pace)}<br><span style="font-size:12.5px;color:var(--muted)">本文は約{n['hours']}時間。章末テストと模擬試験を含めて{study_time.hours(pace['total'])}</span></dd><dt>用語集</dt><dd>{n['glossary']}語</dd><dt>料金</dt><dd>第1〜2章・10問力試しは無料<br><span style="font-size:12.5px;color:var(--muted)">第3〜11章・模擬試験は会員プラン（月額1,480円・税込。全講座見放題）<br>会社の経費で申し込む方へ。見積書・請求書・領収書の発行が可能です（<a href="{r}contact/?kind=paperwork">お問い合わせ</a>から）</span></dd></dl>
<p style="margin:16px 0 6px"><a class="btn gold" style="width:100%" href="{r}my/plan/">会員プランに申し込む</a></p>
<p style="margin:0 0 12px;font-size:12px;color:var(--muted)">申し込みには、メールアドレスだけのログインが要ります（パスワードは使いません）。いつでも解約できます</p>
<p style="margin:0 0 8px"><a class="btn line" style="width:100%" href="{r}learn/#ch01">無料の第1章から始める</a></p>
<p style="margin:0"><a class="btn line" style="width:100%" href="{r}learn/#quiz">まず10問力試し</a></p>
<div class="side-badge">{audio_badge(o, r, small=True)}</div></div></div>
</div></div>"""
    pub_page(path, COURSE_NAME, "サテライトデータビジネス検定の対策講座（勉強法・対策）。社内に先輩がいなくても、ひとりでも、シラバスの6科目を11章・500問の予想問題と練習問題・模擬試験2回で。場面ごとの学ぶ順番つき。第1〜2章は無料。", body, "courses/")

    # 試験情報
    path = "exam/index.html"; r = rel(path)
    subj_rows = "".join(f'<tr><th>科目{s["no"]}</th><td>{esc(s["title"])}</td><td>{esc(s["goal"])}</td><td>{"・".join(f"第{c["no"]}章" for c in o["chapters"] if c.get("subject") == s["no"])}</td></tr>' for s in o["subjects"])
    body = pagehead("試験情報と勉強法", "できる人を、物差しで示す。サテライトデータビジネス検定を受けようとしている社会人の方へ、科目の範囲と、何から・どの順に勉強するかをまとめました。", ((r, "トップ"),), "Exam") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px">{quiz_cta(r)}<div class="prose">
<div class="callout"><p><b>日程・申込方法・受験料・試験の形式は、必ず<a href="{OFFICIAL}" target="_blank" rel="noopener">検定の公式サイト</a>でご確認ください。</b>このページは、学ぶ順番を考えるために当講座がまとめたものです。</p></div>
<h2 id="next">次の試験はいつ？</h2>
<p>第1回は、2026年3月19日（木）〜21日（土）に、自宅や会社のパソコンで受ける形（IBT）で行われました。50問程度・60分の多肢選択式でした（<a href="https://sorabatake.jp/45219/" target="_blank" rel="noopener">宙畑 2026年3月11日の記事</a>）。</p>
<p><b>第2回からの日程は、まだ決まっていません。</b>公式サイトのお知らせ（2026年7月27日）では、次回の検定日程は「来年以降を予定しており、詳細は検討中」とされています。お知らせが出たのが2026年なので、2027年以降の予定です（当講座が2026年12月19日に公式サイトで確かめました）。第1回の検定料は、一般7,150円・学生3,575円（税込）でした。最新の日程と検定料は<a href="{OFFICIAL}" target="_blank" rel="noopener">検定の公式サイト</a>でご確認ください。発表を見落としたくない方は、当講座が発表を確かめたときに1回だけメールでお知らせします。</p>
<p><a class="btn line" href="{r}waitlist/?p=sdb-exam-date">次回の日程が出たら知らせてもらう</a></p>
<p>日程が決まる前でも、始めておくと本番の前に余裕ができます。読む時間の目安は全{n['chapters']}章で約{n['hours']}時間なので、<b>1日30分なら約{round(n['hours']*2/7)}週</b>、<b>週末に2時間ずつなら約{-(-n['hours']//2)}週</b>で一通り読めます（章末テストの解き直しと模擬試験の時間は別です）。</p>
<h2 id="difficulty">難易度・合格率・合格点は？</h2>
<p><b>合格率・合格者数・合格点は、当講座が2026年12月19日に調べた範囲では公表されていませんでした。</b>そのため、このページでは「難しい」「やさしい」とは書きません。分かっているのは、第1回が50問程度・60分の多肢選択式だったことと、出題の範囲がシラバスの6科目だということです（上の宙畑の記事と、公式サイトのシラバス）。</p>
<p>自分にとっての難しさを知るいちばん早い方法は、実際に解いてみることです。<a href="{r}learn/#quiz">10問力試し</a>（約5分・登録なし）で6科目から10問を解くと、どの科目が手薄かが分かります。合格率などが公表されたら、このページに出典つきで書き足します。</p>
<h2>シラバスの6科目と、この講座の章</h2>
<p>検定のシラバス（2026年1月20日版）は、6つの科目に分かれています。この講座は科目の順に11章で学びます。</p>
<div class="scroll-x"><table><thead><tr><th>科目</th><th>名前</th><th>この講座での目標</th><th>章</th></tr></thead><tbody>{subj_rows}</tbody></table></div>
<h2 id="books">公式の参考図書と、この講座</h2>
<p>検定の公式サイトには、参考図書として次の3冊が、シラバスの対応科目つきで挙がっています（当講座が2026年12月19日に確かめました）。</p>
<div class="scroll-x"><table><thead><tr><th>参考図書</th><th>発行</th><th>公式サイトに書かれた対応科目</th></tr></thead><tbody>
<tr><td><a href="https://book.impress.co.jp/books/1120101188" target="_blank" rel="noopener">いちばんやさしい衛星データビジネスの教本</a>（神武直彦・恩田靖・片岡義明）</td><td>インプレス、2022年6月</td><td>ビジネス環境、歴史といまのトレンド、社会への価値貢献</td></tr>
<tr><td><a href="https://www.rssj.or.jp/publications/textbook2/" target="_blank" rel="noopener">基礎からわかるリモートセンシング 第2版</a>（日本リモートセンシング学会 編著）</td><td>理工図書、2025年2月</td><td>地球観測衛星とそのデータとは</td></tr>
<tr><td><a href="https://www.yuhikaku.co.jp/books/detail/9784641126510" target="_blank" rel="noopener">宇宙ビジネスのための宇宙法入門 第3版</a>（小塚荘一郎・佐藤雅彦 編著）</td><td>有斐閣、2024年5月</td><td>地球観測衛星とそのデータとは</td></tr>
</tbody></table></div>
<p>ほかの参考図書・資料は、公式サイトの「参考図書・資料」の PDF にまとまっています。</p>
<p>この講座は、参考図書の要約ではありません。シラバスの6科目にそって当講座が書き、上の表の章で学びます。本を読むか迷う方は、まず<a href="{r}learn/#quiz">10問力試し</a>で手薄な科目を見つけ、その科目は講座の章で練習問題を解きながら学び、もっと深く読みたい科目だけ本を合わせる、という使い分けができます。どちらでも、最後は練習問題と<a href="{r}courses/sdb/#mock">模擬試験</a>で、覚えたかを確かめます。</p>
<h2>この講座での準備の仕方</h2>
<ul><li>理解チェックと章末テストは章ごとの練習問題、模擬試験は本番の形式に合わせた予想問題で、どれも4択です。模擬試験は1回50問・60分（1問あたり約72秒）です。</li>
<li>合格ラインは公開されていないため、この講座では<b>章ごとに正答率7割</b>を目安にしています。</li>
<li>検定の過去問は公表されていないため、問題はすべてこの講座がシラバスにそって作った予想問題と練習問題です（下の「過去問について」）。</li></ul>
<h2 id="study">勉強法　何から、どの順に</h2>
<ol><li><b><a href="{r}learn/#quiz">まず10問力試し</a>（約5分・無料）。</b>6科目から10問を解くと、どの章から始めるとよいかが分かります。</li>
<li><b>第1章から順に読む。</b>1ステップは読む目安5分前後で、全{n['chapters']}章・約{n['hours']}時間です。読んだあとの理解チェックで、言葉を覚えたかをすぐ確かめます。通勤や昼休みの1〜2ステップずつでも進められます。</li>
<li><b>章末テストで7割を目安に。</b>届かなかった章は、問題復習で間違えた問題だけを解き直します。</li>
<li><b>最後に<a href="{r}courses/sdb/#mock">模擬試験</a>。</b>本番に近い1回50問・60分を2回。点の低い科目の章に戻ります。</li></ol>
<div class="panel plan-cta" id="apply"><h3 style="margin:0 0 6px;font-size:17px">第3〜11章と模擬試験2回は、会員プランで</h3>
<p style="margin:0 0 12px;font-size:14px">月額1,480円（税込）で、全講座・業界別レポート・PDF版・サットAIが見放題です。第1〜2章と10問力試しは、登録なしで無料です。登録はメールアドレスだけで、パスワードは使いません。</p>
<p class="plan-cta-btns"><a class="btn gold" href="{r}my/plan/">会員登録する</a><a class="btn line" href="{r}courses/sdb/">講座の内容を見る</a></p></div>
<p>勉強の合間に、検定の範囲の話が実際のニュースや活用事例でどう使われているかを知りたい方は、<a href="{LINE_URL}" target="_blank" rel="noopener" data-line="exam">LINE の公式アカウント</a>（無料）もどうぞ。火曜と金曜の朝に、新しい記事を1本ずつお届けします。分からない言葉は、LINE のトークでサットAIにそのまま質問できます。</p>
<h2 id="tips">覚えたことを、使える形にする4つのコツ</h2>
<p>学び方の研究で効果が確かめられている方法を、この講座の使い方に当てはめました（研究の多くは学生を対象にしたもので、衛星データの学習で直接確かめたものではありません）。</p>
<ol><li><b>読み返すより、解く。</b>再読や線を引くより、練習問題を解くことと、日をあけて繰り返すことのほうが効果が高いとされています（Dunlosky ほか 2013）。章を読み終えたら理解チェックを解き、数日後に問題復習で解き直します。</li>
<li><b>自分の言葉で説明してみる。</b>人は仕組みを分かったつもりになりやすく、説明しようとして初めて理解の浅さに気づくことが知られています（Rozenblit・Keil 2002）。「なぜ SAR は雲があっても地表が見えるのか」を1文で言えるかを確かめます。</li>
<li><b>事例は2つ並べて比べる。</b>事例を1つずつ覚えるより、2つを比べて共通の原理を言葉にしたほうが、別の場面に使えるようになるという実験があります（Gentner ほか 2003）。第7章の活用事例は、分野の違う2つを並べて「どちらも衛星の何を使っているか」を考えます。</li>
<li><b>できないことも一緒に覚える。</b>光学の衛星は雲の下を写せない、撮りたい日に撮れるとは限らない、など。できることだけを覚えると、場面に合うデータを選ぶ問題で迷います。</li></ol>
<h2 id="kakomon">過去問について</h2>
<p><b>サテライトデータビジネス検定の過去問は、当講座が2026年12月16日に調べた範囲では公表されていませんでした。</b>過去問を解いて慣れる、という準備はいまのところできません。</p>
<p>そこでこの講座では、検定のシラバスにそって作った<b>予想問題と練習問題</b>（合わせて{n['questions']}問の4択）で準備します。</p>
<ul><li><b>練習問題</b>は、各ステップの理解チェックと章末テストです。読んだことを覚えたかを、章ごとにすぐ確かめます。</li>
<li><b>予想問題</b>は、模擬試験2回です。第1回（50問程度・60分の多肢選択式）に合わせて1回50問・60分にし、6科目から出題を予想して作りました。</li></ul>
<p>どれも過去問や本試験の問題を写したものではなく、本番に同じ問題が出ることを約束するものでもありません。過去問や例題が公表されたら、このページでお知らせします。公式の問題や参考図書は、<a href="{OFFICIAL}" target="_blank" rel="noopener">検定の公式サイト</a>でご確認ください。</p>
<h2 id="resume">合格したら、名刺や履歴書にどう書く？</h2>
<p>第1回の発表では、合格した人には、サテライトデータビジネス委員会が認定する合格証とオープンバッジ（Web で示せるバッジ）が出るとされています（<a href="https://ascii.jp/elem/000/004/376/4376356/" target="_blank" rel="noopener">ASCII 2026年2月25日の記事</a>）。名前の書き方やバッジの使い方の決まりは、<a href="{OFFICIAL}" target="_blank" rel="noopener">検定の公式サイト</a>と合格証の表記に合わせてください。</p>
<ul><li><b>履歴書の資格欄</b>は、ほかの検定と同じく、合格した年月と検定の名前を略さずに書くのが基本です。たとえば「20XX年X月　サテライトデータビジネス検定 合格」（年月は、合格証に書かれた日付を使います）。</li>
<li><b>職務経歴書や面接</b>では、名前だけでは何ができるかが伝わりにくいので、「どのデータで、誰の、どんな課題を解けるか」を1〜2行で添えます。考え方は、無料の<a href="{r}learn/career/#ch01/s6">宇宙業界の仕事入門のステップ6「学んだことを、外から見える形で示す」</a>にあります。</li>
<li><b>名刺</b>に資格を載せてよいかは、会社の決まりを確かめてください。</li></ul>
<p>検定のほかに、当社の独自資格（<a href="{r}courses/#certs">SD認定</a>）の合格者は「SD認定 衛星データビジネス活用」のように書けます。「SD認定」は Satellite to Decision（Spacify合同会社が運営）独自の認定で、サテライトデータビジネス検定とは別のものです。</p>
<h2 id="career">宇宙業界への転職を考えている方へ</h2>
<p>検定の6科目は、宇宙業界、とくに衛星データの仕事で毎日のように出てくる言葉と仕組みの範囲です。業界にどんな仕事があり、どの章の知識がどこで要るかを、<a href="{r}career/">宇宙業界で働きたい方へ</a>にまとめました。</p>
<h2>公式の情報</h2>
<ul><li><a href="{OFFICIAL}" target="_blank" rel="noopener">サテライトデータビジネス検定 公式サイト</a></li></ul>
</div><p class="plan-cta-btns" style="margin-top:28px"><a class="btn gold" href="{r}my/plan/">会員登録する</a><a class="btn line" href="{r}learn/#quiz">まず10問力試し（無料）</a></p></div>"""
    pub_page(path, "サテライトデータビジネス検定の勉強法と試験情報", "サテライトデータビジネス検定の勉強法と試験情報。次の試験はいつか（第1回の実施と、次回の日程の確かめ方）、難易度・合格率は公表されているか、シラバスの6科目と章の対応、何から勉強するか、勉強時間の目安、過去問は公表されているか（予想問題と練習問題での準備）、公式の参考図書3冊と講座の使い分け、合格したら履歴書にどう書くか。", body, "exam/")

    career_page(o, n)
    glossary_page(o, n)
    career_intro.build(sys.modules[__name__])

    faq_page()

    # お問い合わせ
    path = "contact/index.html"; r = rel(path)
    body = pagehead("お問い合わせ", "ご相談、ご質問、講座や記事の誤りのご指摘を受け付けます。", ((r, "トップ"),), "Contact") + \
        f'<div class="narrow" style="padding-top:30px;padding-bottom:60px"><p>送る前に、<a href="{r}faq/">よくある質問</a>もご覧ください。</p>{contact_form(r)}</div>'
    pub_page(path, "お問い合わせ", "Satellite to Decision へのお問い合わせ。", body, "contact/")

    # このサイトについて
    path = "about/index.html"; r = rel(path)
    # 私たちについて：軌道が回るヒーロー、衛星→データ→判断の流れ、アイコンのカード、数字、スクロールで現れる動き（about.css と about.js は下の文字列）
    def aic(paths, accent=""):
        return f'<svg class="ab-ic" viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{paths}{accent}</svg>'
    IC = {"sat": aic('<rect x="19" y="19" width="10" height="10" rx="1.5"/><path d="M19 24H8M29 24h11M8 18v12M40 18v12M24 19v-5M21 14h6"/>', '<circle cx="24" cy="38" r="3" fill="#e0a21b" stroke="none"/>'),
          "data": aic('<rect x="8" y="8" width="32" height="32" rx="3"/><path d="M8 19h32M8 29h32M19 8v32M29 8v32"/>', '<rect x="29" y="19" width="11" height="10" fill="#e0a21b" stroke="none" opacity=".85"/>'),
          "dec": aic('<path d="M10 38V24M20 38V16M30 38V26M40 38V10"/><path d="M6 40h38"/>', '<circle cx="40" cy="10" r="3.5" fill="#e0a21b" stroke="none"/>'),
          "learn": aic('<path d="M6 16l18-8 18 8-18 8z"/><path d="M14 20v10c4 4 16 4 20 0V20"/>', '<circle cx="42" cy="28" r="3" fill="#e0a21b" stroke="none"/>'),
          "path": aic('<circle cx="10" cy="38" r="4"/><circle cx="38" cy="10" r="4"/><path d="M14 38h10a6 6 0 0 0 0-12h-4a6 6 0 0 1 0-12h14" stroke-dasharray="3 4"/>', '<circle cx="38" cy="10" r="4" fill="#e0a21b" stroke="none"/>'),
          "badge": aic('<circle cx="24" cy="20" r="11"/><path d="M17 29l-4 12 11-5 11 5-4-12"/>', '<path d="M19.5 20l3 3 6-6" stroke="#e0a21b"/>'),
          "scale": aic('<path d="M24 8v32M14 40h20M10 14h28"/><path d="M10 14l-5 12h10zM38 14l-5 12h10z"/>', '<circle cx="24" cy="8" r="3" fill="#e0a21b" stroke="none"/>'),
          "coin": aic('<circle cx="24" cy="24" r="15"/><path d="M13 35L35 13"/>', '<circle cx="24" cy="24" r="4" fill="#e0a21b" stroke="none"/>'),
          "src": aic('<path d="M12 6h18l8 8v28H12z"/><path d="M30 6v8h8M18 22h14M18 29h14M18 36h8"/>', '<circle cx="38" cy="38" r="5" fill="#e0a21b" stroke="none"/>')}
    flow = [("sat", "Satellite", "衛星", "宇宙から、地球を毎日のように測っています。"),
            ("data", "Data", "データ", "画像と数値を、目的に合わせて選び、読み解きます。"),
            ("dec", "Decision", "判断", "業務の判断に使い、できないことも見きわめます。")]
    flow_html = '<span class="ab-flow-line" aria-hidden="true"></span>'.join(
        f'<div class="ab-step rv" style="--d:{k * 120}ms"><div class="ab-badge">{IC[ic]}</div><p class="ab-en">{en}</p><h3>{ja}</h3><p>{d}</p></div>' for k, (ic, en, ja, d) in enumerate(flow))
    aims = [("learn", "学ぶ", "1ステップ約5分の本文と練習問題で、衛星データの基礎を順に身につける。"),
            ("path", "続ける", "どこから、どの順に学ぶかを示し、ひとりでも最後まで進められるようにする。"),
            ("badge", "示す", "検定の準備と独自の資格（SD認定）で、学んだことを名刺や履歴書に書ける形にする。")]
    aims_html = "".join(f'<div class="ab-card rv" style="--d:{k * 100}ms"><div class="ab-badge">{IC[ic]}</div><h3>{h}</h3><p>{d}</p></div>' for k, (ic, h, d) in enumerate(aims))
    pol = [("scale", "特定の事業者を勧めません", "講座・記事・レポートで、特定の衛星会社や解析会社に誘導することはしません。"),
           ("coin", "事業者からお金を受け取りません", "掲載料や紹介料はいただきません。"),
           ("src", "根拠を示します", "数字と事例には出典を付け、自分たちで分析した結果は、どうやって出したかも公開します。")]
    pol_html = "".join(f'<li class="ab-pol rv" style="--d:{k * 100}ms"><div class="ab-badge sm">{IC[ic]}</div><div><b>{h}</b><p>{d}</p></div></li>' for k, (ic, h, d) in enumerate(pol))
    nums = [(n["chapters"], "章", "検定対策講座"), (n["questions"], "問", "理解チェック・章末テスト・模擬試験"), (n["glossary"], "語", "用語集"), (2, "回", "模擬試験")]
    nums_html = "".join(f'<div class="rv" style="--d:{k * 90}ms"><b class="ab-num" data-to="{v}">{v}</b><span class="ab-unit">{u}</span><p>{t}</p></div>' for k, (v, u, t) in enumerate(nums))
    body = ab_hero(r, "About", "衛星データを、<br>自分で判断に使える人を<br>増やすために。",
                   f"{SITE_NAME} は、衛星データの講座と練習問題、検定の準備をまとめた学びの場所です。") + f"""
<section class="ab-sec"><div class="wrap"><p class="eyebrow rv">Our name</p><h2 class="rv">衛星から、判断まで。</h2>
<p class="ab-sub rv">名前の Satellite to Decision には、衛星（Satellite）のデータを、仕事の判断（Decision）につなげる人を増やしたい、という思いを込めています。</p>
<div class="ab-flow">{flow_html}</div></div></section>
<section class="ab-sec alt"><div class="wrap"><p class="eyebrow rv">Mission</p><h2 class="rv">私たちが目指すこと</h2>
<p class="ab-sub rv">衛星データは新しい分野です。身近に教わる人がいなくても、ひとりで学ぶことになっても、基礎を順に身につけ、学んだことを示せるようにしたいと考えています。</p>
<div class="ab-cards">{aims_html}</div></div></section>
<section class="ab-nums"><div class="wrap">{nums_html}</div></section>
<section class="ab-sec" id="policy"><div class="wrap"><p class="eyebrow rv">Neutrality</p><h2 class="rv">中立性の方針</h2>
<ol class="ab-pols">{pol_html}</ol></div></section>
{team_section(r)}<section class="ab-sec alt" id="company"><div class="wrap narrow0"><p class="eyebrow rv">Company</p><h2 class="rv">会社概要</h2>
<div class="ab-co rv"><div class="ab-co-logo">{LOGO}</div><table><tbody>{f'<tr><th>本社</th><td>{esc(team_data()["hq"])}</td></tr><tr><th>日本の運営会社</th><td>Spacify合同会社</td></tr>' if (team_data() or {}).get("hq") else '<tr><th>運営</th><td>Spacify合同会社</td></tr>'}<tr><th>サービス名</th><td>{SITE_NAME}</td></tr>{f'<tr><th>事業展開</th><td>{regions_html({k: v for k, v in (team_data() or {}).items() if k not in ("hq", "reach")}, "co-regions")}</td></tr>' if (team_data() or {}).get("regions") else ''}{f'<tr><th>総登録者数</th><td>{esc((team_data() or {})["reach"]["lead"].replace("の総登録者数", ""))}で <b>{esc((team_data() or {})["reach"]["num"])}</b>（{esc((team_data() or {})["reach"].get("asof", ""))}）</td></tr>' if (team_data() or {}).get("reach") else ''}<tr><th>お問い合わせ</th><td><a href="{r}contact/">お問い合わせフォーム</a></td></tr></tbody></table></div></div></section>
<div class="narrow" style="padding-top:40px;padding-bottom:60px"><div class="prose">
<details class="ab-more" id="course"><summary>この講座の情報と利用について</summary>
<h3>合格を保証しません</h3><p>この講座で学んでも、検定に合格することは保証しません。合否は、受験される方ご自身の学習と試験の結果によります。</p>
<h3>情報の時点</h3><p>章立てと内容は、検定のシラバス（2026年1月20日版）にもとづき、作成した時点の情報で書いています。試験日程・申込方法・出題範囲・試験形式は変わることがあります。<b>最新の情報は、必ず<a href="{OFFICIAL}" target="_blank" rel="noopener">検定の公式サイト</a>でご確認ください。</b>衛星の数、市場規模、法令などの数値や制度は、各章の出典に書いた時点のものです。</p>
<h3>問題について</h3><p>検定の過去問は公表されていないため、理解チェック・章末テストの練習問題と、模擬試験の予想問題は、すべてこの講座が検定のシラバスにそって作ったものです。検定の過去問や本試験の問題は使っていません。問題に出てくる場面・会社・地名は架空のものです。</p>
<h3>特集記事と動画</h3><p>特集記事（ニュース・活用事例・市場レポート）と動画は、{SITE_NAME} が公表された資料をもとに書いています。特定の事業者やサービスを勧めるものではありません。</p>
<h3>内容の誤りを見つけたら</h3><p>正確さには注意していますが、誤りが含まれる可能性があります。誤りに気づいた方は、章とステップ、または記事の題名を添えて<a href="{r}contact/">お問い合わせ</a>からお知らせください。確認のうえ修正します。</p>
<h3>この講座の利用について</h3><p>本文・図・問題の著作権は {SITE_NAME}（Spacify合同会社）に帰属します。個人の学習のために使っていただけます。無断での転載・再配布はご遠慮ください。この講座の情報をもとに行った判断や行動の結果について、当方は責任を負いかねます。</p>
</details>
</div></div>
<script src="{r}assets/about.js" defer></script>"""
    pub_page(path, "私たちについて", "Satellite to Decision は、衛星データを自分で判断に使える人を増やすための学びの場所です。目指すこと、中立性の方針、会社概要。", body, "about/")

    # プライバシーポリシー
    path = "privacy/index.html"; r = rel(path)
    body = pagehead("プライバシーポリシー", "学習の記録とメールアドレスの扱い、外部への送信について。", ((r, "トップ"),), "Privacy") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px"><div class="prose">
<h2>1. 運営者</h2><p>Spacify合同会社（{SITE_NAME}）。所在地は東京都台東区、連絡先は customer.hub@satellite-to-decision.com（<a href="{r}contact/">お問い合わせフォーム</a>からもご連絡いただけます）。番地などの詳しい住所は、ご請求があれば遅滞なくお知らせします。</p>
<h2>2. 取得する情報</h2>
<table><thead><tr><th>情報</th><th>どこに残るか</th></tr></thead><tbody>
<tr><td>学習の記録（進み具合、問題への解答、テストの点数、ノートとメモ）</td><td><b>ログインしていないとき</b>は、お使いのブラウザの中（localStorage）だけに保存されます（下の「問題の選択の集計」を除き、運営者には送られません）。<br><b>ログインしているとき</b>は、ほかの端末でも続きから学べるように、下の「外部送信について」の Supabase にも保存されます。</td></tr>
<tr><td>メールアドレス（ログインした場合）</td><td>ログインのメールを送るためと、会員を見分けるために、Supabase に保存されます。</td></tr>
<tr><td>お問い合わせの内容（お名前、メールアドレス、本文など）</td><td>お問い合わせいただいた場合だけ、運営者が受け取ります（下の「外部送信について」）。</td></tr>
<tr><td>業界の方としてのレポートの受け取り（会社名・団体名、部署）</td><td>業界別レポートの全文を、その業界で働く方として受け取ったときだけ、ログインしたアカウントと一緒に Supabase に保存され、その業界の方への提供かの確認と、レポートの改善に使います。</td></tr>
<tr><td>法人のお見積りの依頼（会社名・団体名、ご担当者のお名前、メールアドレス、品目と数、ご要望）</td><td>「法人の方へ」のフォームで依頼したときだけ、Supabase に保存され、お見積書の作成と送付に使います。</td></tr>
<tr><td>無料の質問（メールアドレス、質問の種類と本文、回答への評価）</td><td>「AI に質問する」のフォームで送ったときだけ、Supabase に保存され、回答の作成と送付に使います。質問の本文は、回答を作るために Anthropic の AI（Claude）に送ります（メールアドレスは送りません）。</td></tr>
<tr><td>ご案内のメールを受け取るかどうか</td><td>学習ページの「記録と設定」で選んだときだけ、Supabase に保存されます。受け取ると選んだ方にだけ、講座の続きや料金のご案内を、多くて月2通お送りします（送信は Resend を使います）。メールの「配信を止める」からいつでも止められます。</td></tr>
<tr><td>問題の選択の集計（10問力試し・章末テスト・模擬試験で、どの選択肢を選んだかと点数）</td><td>解き終わったときに、名前やメールアドレス、ログインの情報を結び付けずに Supabase に送ります。問題の難しさや分かりにくい選択肢を見つけ、問題を直すためにだけ使います。</td></tr>
<tr><td>はじめて来た経路（「X」「YouTube」「検索」のような、どこから来たかの種類と、最初に開いたページの場所）</td><td>はじめてこのサイトを開いたときに、お使いのブラウザに保存し、その種類だけを、名前やメールアドレス、IPアドレスを結び付けずに Supabase に1回送ります。問題を解き終わったときの集計にも、この種類を添えます。ログインしたときは、学習の記録と一緒に保存されます。どの発信が役に立っているかを数え、発信を見直すためにだけ使います。</td></tr>
<tr><td>1問アンケートの答え（満足度の5段階と、任意の理由。合格から3・6・12か月のころの、社内で企画を通したかどうかの1問を含む）</td><td>学習ページで答えたときだけ、Supabase に保存されます。名前やメールアドレスは結び付けず、講座の改善にだけ使います。</td></tr>
<tr><td>友だちの紹介（紹介の番号、誰の紹介で会員になったか）</td><td>紹介のリンクを作ったときと、紹介のリンクから会員になったときだけ、Supabase に保存されます。割引を付けるためと、紹介した人数をご本人に示すために使います。紹介のリンクで来た方のブラウザには、紹介の番号を60日のあいだ保存します。</td></tr>
<tr><td>法人ライセンスの受講者（メールアドレス、進み具合の数）</td><td>法人の担当者が受講者を登録したときだけ、Supabase に保存されます。担当者は、受講者の終えたステップの数・最後に学んだ日・模擬試験の最高点を見られます（解答やノートの中身は見られません）。受講者の学習ページの「記録と設定」に、このことを表示します。</td></tr>
<tr><td>合格の体験（呼び名、お仕事など、本文、満足度）</td><td>受験のあとの欄で「紹介してよい」を選んで送ったときだけ、Supabase に保存されます。メールアドレスは結び付けません。点検のうえ、サイト・X・note で紹介することがあります。取り下げは<a href="{r}contact/">お問い合わせ</a>から受け付けます。</td></tr>
<tr><td>有料顧問チャットの質問と回答</td><td>有料顧問チャットで質問を送ったときだけ、Supabase に保存され、回答の作成とお送りに使います。質問の本文は、回答の下書きを作るために Anthropic の AI（Claude）に送ります（メールアドレスは送りません）。回答が届いたことは、登録のメールアドレスにお知らせします。</td></tr>
<tr><td>予約・お知らせの登録（メールアドレス、商品、任意のご要望）</td><td>「予約・お知らせの登録」で送ったときだけ Supabase に保存され、その商品ができたときのお知らせを1回送るためと、どの商品が求められているかを数えるためにだけ使います。</td></tr>
<tr><td>業界別レポートの購入（どのレポートを買ったか）</td><td>買い切りで購入したときに Supabase に保存され、本文を読めるようにするために使います。</td></tr>
<tr><td>PDF版のご注文（メールアドレス、透かしに入れるお名前、注文番号）</td><td>PDF版を購入したときに Supabase に保存され、お名前と注文番号の透かしを入れたファイルを作ってお送りするためと、お問い合わせに答えるためにだけ使います。ファイルは Supabase の非公開の置き場に保存し、ご本人だけがダウンロードできます。</td></tr>
<tr><td>サットSPACE のプロフィール・つながり・メッセージ（表示の名前、会社・肩書き、ラベル、自己紹介、申請とメッセージの本文、だれのページを見たか、ブロックと通報）</td><td>サットSPACE に登録したときだけ Supabase に保存されます。プロフィールは、サットSPACE に登録したログイン中の方に見えます。メッセージは、つながった2人のあいだだけで見えます。運営は、通報があったときと決まりに反するおそれがあるときに内容を確かめます。メールアドレスは相手に見せません。登録をやめると消えます。</td></tr>
<tr><td>アクセスの記録（IPアドレス、日時、ブラウザの種類、閲覧したページ）</td><td>サイトの配信事業者（GitHub）のサーバに、通常の運用として記録されることがあります。</td></tr>
</tbody></table>
<p>パスワードは使わないため、お預かりしていません。アクセス解析は、Cookie を使わず個人を追わない Cloudflare Web Analytics だけを使っています（下の「外部送信について」）。広告タグと、Cookie を使った追跡は使っていません。文字は端末に入っている書体で表示し、外部から読み込んでいません。使い始めるものがあるときは、このページを先に更新します。</p>
<h2>3. 利用の目的</h2><ul><li>ログインと、学習の記録をほかの端末と同じにするため</li><li>お問い合わせと無料の質問への回答、法人のお見積書の作成・送付</li><li>講座と記事の内容の誤りの修正と改善</li><li>サイトの安全な運用</li></ul>
<h2>4. 第三者への提供</h2><p>ご本人の同意がある場合と法令にもとづく場合を除き、個人情報を第三者に提供しません。</p>
<h2 id="external">5. 外部送信について</h2>
<table><tbody><tr><th>送信先</th><td>Google LLC（Google フォーム）</td></tr><tr><th>送られるとき</th><td>お問い合わせのフォームで「送信する」を押したときだけ</td></tr><tr><th>送られる情報</th><td>フォームに入力した内容と、通信に含まれる情報（IPアドレス、ブラウザの種類など）</td></tr><tr><th>目的</th><td>お問い合わせを受け付けるため</td></tr><tr><th>送信先での扱い</th><td><a href="https://policies.google.com/privacy?hl=ja" target="_blank" rel="noopener">Google プライバシーポリシー</a></td></tr></tbody></table>
<table><tbody><tr><th>送信先</th><td>Supabase, Inc.（米国の会社。データは東京の設備に保存する設定にしています）</td></tr><tr><th>送られるとき</th><td>ログインの画面でメールを送るとき、ログインしている間に学習したとき、法人のお見積りを依頼したとき、無料の質問を送ったとき、1問アンケートに答えたとき、力試し・テスト・模擬試験を解き終わったとき、はじめてこのサイトを開いたとき</td></tr><tr><th>送られる情報</th><td>メールアドレス、学習の記録、通信に含まれる情報（IPアドレス、ブラウザの種類など）</td></tr><tr><th>目的</th><td>ログインと、学習の記録の保存のため</td></tr><tr><th>送信先での扱い</th><td><a href="https://supabase.com/privacy" target="_blank" rel="noopener">Supabase のプライバシーポリシー</a></td></tr></tbody></table>
<table><tbody><tr><th>送信先</th><td>Resend（Plus Five Five, Inc.。米国の会社。送信は東京の設備から行う設定にしています）</td></tr><tr><th>送られるとき</th><td>ログインのメールと、法人のお見積書・お返事、無料の質問への回答を送るとき</td></tr><tr><th>送られる情報</th><td>宛先のメールアドレスと、メールの本文（ログイン用のリンクと番号）</td></tr><tr><th>目的</th><td>ログインのメールを届けるため</td></tr><tr><th>送信先での扱い</th><td><a href="https://resend.com/legal/privacy-policy" target="_blank" rel="noopener">Resend のプライバシーポリシー</a></td></tr></tbody></table>
<table><tbody><tr><th>送信先</th><td>国土交通省 国土地理院（地理院タイル）</td></tr><tr><th>送られるとき</th><td>要件の相談（<a href="{r}business/rfp/">business/rfp/</a>）で「地図を開いて描く」を押したとき、解析のツール（<a href="{r}lab/flood/">lab/flood/</a> など、lab/ のページ）で「地図を開く」を押したときだけ</td></tr><tr><th>送られる情報</th><td>表示する地図の場所と縮尺、通信に含まれる情報（IPアドレスなど）。描いた範囲や入力した内容は送られません</td></tr><tr><th>目的</th><td>対象の範囲を地図に描けるようにするため</td></tr><tr><th>送信先での扱い</th><td><a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイルについて（国土地理院）</a></td></tr></tbody></table>
<table id="pc"><tbody><tr><th>送信先</th><td>Microsoft Corporation（Microsoft Planetary Computer）</td></tr><tr><th>送られるとき</th><td>解析のツール（<a href="{r}lab/flood/">浸水域</a>・<a href="{r}lab/buildings/">新しい建物・造成地</a>・<a href="{r}lab/veg/">植物の育ち</a>・<a href="{r}lab/burn/">焼け跡・伐採</a>・<a href="{r}lab/water/">水域と雪</a>・<a href="{r}lab/ash/">火山の降灰域</a>・<a href="{r}lab/rice/">田植えと稲の育ち</a>・<a href="{r}lab/landcover/">土地の使われ方</a>）で解析のボタンを押したときだけ</td></tr><tr><th>送られる情報</th><td>描いた範囲（緯度と経度の四角）、入れた日付や年、通信に含まれる情報（IPアドレスなど）。お名前やメールアドレスは送られません</td></tr><tr><th>目的</th><td>その範囲と日付の衛星画像（Sentinel-1・Sentinel-2）と、土地被覆の地図（Impact Observatory・Esri）を探して受け取るため。解析の計算はお使いのブラウザの中だけで行います</td></tr><tr><th>送信先での扱い</th><td><a href="https://planetarycomputer.microsoft.com/terms-of-use" target="_blank" rel="noopener">Planetary Computer の利用規約（Microsoft）</a>、<a href="https://privacy.microsoft.com/ja-jp/privacystatement" target="_blank" rel="noopener">Microsoft のプライバシーに関する声明</a></td></tr></tbody></table>
<table><tbody><tr><th>送信先</th><td>Cloudflare, Inc.（Cloudflare Web Analytics）</td></tr><tr><th>送られるとき</th><td>このサイトのページを開いたとき</td></tr><tr><th>送られる情報</th><td>開いたページのアドレス、参照元、ブラウザと端末の種類、表示の速さ、通信に含まれる情報（IPアドレスなど）。Cookie は使わず、個人を見分ける情報は作りません</td></tr><tr><th>目的</th><td>どのページがどれだけ読まれているかを数え、サイトを良くするため</td></tr><tr><th>送信先での扱い</th><td><a href="https://www.cloudflare.com/ja-jp/privacypolicy/" target="_blank" rel="noopener">Cloudflare のプライバシーポリシー</a></td></tr></tbody></table>
<table><tbody><tr><th>送信先</th><td>Stripe, Inc.（Stripe）</td></tr><tr><th>送られるとき</th><td>会員プランに申し込むとき、支払い方法を変えるとき、解約するとき</td></tr><tr><th>送られる情報</th><td>メールアドレス、カードの情報（カードの番号は Stripe の画面に入力し、当社は受け取りません）、通信に含まれる情報</td></tr><tr><th>目的</th><td>会員プランの決済と、契約の管理のため</td></tr><tr><th>送信先での扱い</th><td><a href="https://stripe.com/jp/privacy" target="_blank" rel="noopener">Stripe のプライバシーポリシー</a></td></tr></tbody></table>
<table id="ai"><tbody><tr><th>送信先</th><td>Anthropic, PBC（米国の会社。AI の Claude）</td></tr><tr><th>送られるとき</th><td>「サットAI」（チャット）で質問を送ったとき、「AI に質問する」のフォームや有料顧問チャットで質問を送ったとき（回答や下書きを作るときに送ります）</td></tr><tr><th>送られる情報</th><td>質問の種類と本文、同じ会話の前のやりとり、回答の根拠にするこのサイトの文章。「サットAI」に資料（PDF・Word・テキスト）を添付したときは、その資料の中身。メールアドレスは送りません</td></tr><tr><th>目的</th><td>質問への回答を作り、点検するため。「サットAI」の会話は、ご本人が履歴を見られるよう Supabase に保存し、履歴の画面から消せます。添付した資料は回答を作るために送るだけで、当社では保存しません（Word とテキストは、お使いのブラウザの中で文字に直してから送ります）</td></tr><tr><th>送信先での扱い</th><td><a href="https://www.anthropic.com/legal/privacy" target="_blank" rel="noopener">Anthropic のプライバシーポリシー</a></td></tr></tbody></table>
<p>動画は YouTube のリンクです。押すと YouTube のページが開き、そこから先は YouTube の扱いになります。</p>
<h2>6. 学習の記録を消すには</h2><p>学習ページの<a href="{r}my/settings/">記録と設定</a>から消せます。ログインしているときは、保存先の記録も同じように消えます。ログインしていないときは、ブラウザの設定から、このサイトのデータを削除しても消えます。メールアドレスを含めて会員の情報をすべて消したいときは、<a href="{r}contact/">お問い合わせ</a>からご連絡ください。</p>
<h2>7. お問い合わせ</h2><p>開示・訂正・削除などのご請求と、このポリシーへのご質問は<a href="{r}contact/">お問い合わせ</a>、または customer.hub@satellite-to-decision.com までご連絡ください。</p>
<h2>8. 改定</h2><p>有料の販売を始めるときは、このポリシーを改定し、内容と実施日をこのページで事前にお知らせします。</p>
<p style="color:var(--muted);font-size:13px">2026年12月6日制定。改定は2026年12月6日（ログインと学習記録の保存を追加）、2026年12月8日（アクセス解析、ログインのメールの送信元、決済の外部送信、法人のお見積りの依頼を追加。連絡先を変更）、2026年12月8日（無料の質問と AI による回答、1問アンケート、ご案内のメールを追加）、2026年12月8日（友だちの紹介、合格の体験、法人ライセンスの受講者を追加）、2026年12月8日（有料顧問チャットを追加）、2026年12月8日（問題の選択の集計を追加）、2026年12月8日（予約・お知らせの登録、業界別レポートの購入を追加）、2026年12月8日（PDF版のご注文を追加）、2026年12月10日（はじめて来た経路を追加）、2026年12月18日（浸水域を調べるツールの画像の取得を追加）、2026年12月18日（新しい建物・造成地を調べるツールを追加）</p>
</div></div>"""
    pub_page(path, "プライバシーポリシー", "学習の記録とメールアドレスの扱いと、外部送信について。", body)


def feat_pic(n):
    if n == 1:
        segs = "".join(f'<rect x="{20 + i * 25}" y="34" width="21" height="7" rx="3.5" fill="{c}"/>' for i, c in enumerate(["#59a5e0"] * 4 + ["#12314f"] + ["#d6dfe9"] * 4 + ["#e0a21b"]))
        return f'<svg viewBox="0 0 290 110" width="100%" height="110">{segs}<rect x="20" y="58" width="250" height="34" rx="8" fill="#fff" stroke="#dfe5ec"/><rect x="32" y="70" width="12" height="12" rx="3" fill="#1a7f52"/><rect x="54" y="72" width="140" height="8" rx="4" fill="#d6dfe9"/></svg>'
    if n == 2:
        cards = "".join(f'<g transform="translate({40 + i * 18} {16 + i * 10})"><rect width="160" height="62" rx="8" fill="#fff" stroke="#dfe5ec"/><rect x="12" y="14" width="90" height="7" rx="3.5" fill="#d6dfe9"/><rect x="12" y="30" width="120" height="7" rx="3.5" fill="#eef1f5"/><circle cx="140" cy="44" r="8" fill="{c}"/></g>' for i, c in enumerate(["#b4432f", "#b4432f", "#1a7f52"]))
        return f'<svg viewBox="0 0 290 110" width="100%" height="110">{cards}</svg>'
    bars = "".join(f'<rect x="{40 + i * 30}" y="{90 - h}" width="16" height="{h}" rx="3" fill="{"#1f5f99" if h > 8 else "#d6dfe9"}"/>' for i, h in enumerate([30, 52, 4, 44, 66, 38, 58]))
    return f'<svg viewBox="0 0 290 110" width="100%" height="110"><line x1="30" y1="90" x2="260" y2="90" stroke="#dfe5ec"/>{bars}<circle cx="252" cy="26" r="14" fill="#e0a21b"/><text x="252" y="31" text-anchor="middle" font-size="13" font-weight="700" fill="#2b1d00">4</text></svg>'


# 講座の路線図：3つの場面ごとに、どの順に学ぶか（講座一覧と検定対策講座のページに出す）
ROUTES = [("場面1　新しい分野", "社内で聞ける人がいない", "社内に教えられる先輩がいない方へ。仕事で使い始めるのに要る順に。",
           [("learn/#quiz", "10問力試し", "無料"), ("learn/#ch05", "第5章 衛星データの種類と特性", "目的に合うデータを選ぶ"),
            ("learn/#ch06", "第6章 制約と可能性", "できないことを知る"), ("learn/#ch07", "第7章 活用の事例", "2つの事例を比べる"),
            ("learn/#ch09", "第9章 モデルと価格", "費用の桁をつかむ"), ("learn/#ch11", "第11章 プラットフォームと調達", "データを手に入れる"),
            ("courses/marketer/", "次に、衛星データビジネス活用講座", "買う判断と社内への説明")]),
          ("場面2　転職", "ひとりで学ぶしかない", "社内研修の外で、ひとりで学ぶ方へ。業界の地図から入って、最後まで。",
           [("career/intro/", "宇宙業界の仕事入門", "無料・6ステップ"), ("learn/#ch01", "第1〜2章", "無料"),
            ("learn/#ch08", "第8章 宇宙産業の構造と市場", "どんな会社と仕事があるか"),
            ("courses/sdb/", "第3〜11章を順に", "章末テスト7割を目安に"), ("courses/analysis/", "技術の仕事なら、衛星データ解析エンジニア講座", "手を動かして示す")]),
          ("場面3　評価の物差しがない", "名刺や履歴書に書きたい", "学んだことを、名刺や履歴書に書いて伝えたい方へ。",
           [("learn/#quiz", "10問力試し", "弱い科目を知る"), ("exam/", "試験情報と勉強法", "範囲と学ぶ順番"),
            ("courses/sdb/", "第1〜11章と章末テスト", "シラバスの6科目"), ("courses/sdb/#mock", "模擬試験2回", "50問・60分"),
            ("exam/", "サテライトデータビジネス検定", "外部の検定・日程は公式サイトで"), ("courses/#certs", "当社の独自資格（SD認定）", "名刺・履歴書に書ける")])]


def scene_routes(r):
    """3つの場面ごとの路線図"""
    out = []
    for k, (name, role, lead, stops) in enumerate(ROUTES, 1):
        # 説明の一覧なのでリンクにしない（2026-12-11 佐藤さんの指示）。u は見直しのための控え
        li = "".join(f'<li><b>{esc(t)}</b><span>{esc(d)}</span></li>' for u, t, d in stops)
        out.append(f'<div class="route" id="route-{k}"><p class="route-role">{esc(role)}</p><h3>{esc(name)}</h3><p>{esc(lead)}</p><ol>{li}</ol></div>')
    return f'<div class="routes">{"".join(out)}</div>'


def course_cards(r):
    """講座一覧。「検定対策」と「独自資格」の2つに分けて並べる"""
    return f"""<h3 class="cc-group">無料の入門</h3><p class="cc-group-sub">宇宙業界への転職を考えている方の、最初の一歩です。</p>
<div class="courses">
<a class="course-card" href="{r}career/intro/"><div class="cc-top"><span class="tag gold">無料</span><small>転職を考えている方へ</small><b>宇宙業界の<br>仕事入門</b></div>
<div class="cc-body"><p>業界の地図、仕事の種類、今の経験との対応、できないこと、学ぶ順番、学んだことの示し方。</p><ul><li>6ステップ・1ステップ10分前後</li><li>練習問題と、自分の言葉で説明する問い</li><li>登録なしで読める</li></ul><div class="cc-foot"><span class="btn small">ステップを見る</span></div></div></a>
</div>
<h3 class="cc-group">検定対策</h3><p class="cc-group-sub">サテライトデータビジネス検定の受験に向けた講座です。</p>
<div class="courses">
<a class="course-card" href="{r}courses/sdb/"><div class="cc-top"><span class="tag gold">公開中</span><small>検定対策</small><b>サテライトデータビジネス検定<br>対策講座</b></div>
<div class="cc-body"><p>シラバスの6科目を11章で。章ごとの練習問題と、予想問題（模擬試験2回）つき。</p><ul><li>全11章・模擬試験2回</li><li>問題復習・学習レポート</li><li>第1〜2章は無料</li>{f'<li class="cc-audio">音声版解説あり（{"・".join(f"第{n}章" for n in audio_chapters())}）。移動中も耳で</li>' if audio_chapters() else ""}</ul><div class="cc-foot"><span class="btn small">講座の内容を見る</span></div></div></a>
</div>
<h3 class="cc-group" id="certs">独自資格（SD認定）</h3><p class="cc-group-sub">Satellite to Decision（Spacify合同会社が運営）が作る資格と、その講座です。合格者は、名刺や履歴書に「SD認定」と書けます（サテライトデータビジネス検定とは別のものです）。講座は会員プランで公開中、検定は受験の申し込みを受け付けています（試験の形式と日程は予定）。</p>
<div class="courses">{certs.cards(certs.load(ROOT), r, esc)}</div>"""



# ---------------------------------------------------------------- 学ぶ・業界レポートのトップ（2026-12-14）
FIELD_LEAD = {"eo": "地球を撮る衛星の画像とデータ。光学とSARで何がわかり、何がわからないかから。",
              "gnss": "GNSS・みちびきで、位置と時刻を知る。建設・農機・物流・ドローンの自動化を支える分野です。",
              "com": "宇宙を経由してつなぐ。山間地・離島・海の上や、災害で地上の回線が切れたときに。",
              "wx": "ひまわりなどの気象衛星と、気象データ。エネルギー・小売・農業の判断に使われます。"}
# 準備中の講座・レポートの予約（data/waitlist.json に同じ id がある）
FIELD_WAIT = {"eo": "course-eo-basic", "gnss": "course-gnss", "com": "course-satcom", "wx": "course-weather"}
COURSE_DESC = {"courses/sdb/": "シラバスの6科目を11章で。章ごとの練習問題と、予想問題（模擬試験2回）つき。第1〜2章は無料。",
               "career/intro/": "業界の地図、仕事の種類、今の経験との対応、学ぶ順番。6ステップ・登録なしで読めます。"} | {f"courses/{k}/": c["card"] for k, c in _FIELD_COURSES.items()}


def field_tabs(panels, label):
    """4分野のタブ。panels は [(分野, 中身の HTML)]。?f=<分野> で開いた状態を残す。JS が無ければ全部が縦に並ぶ"""
    tabs = "".join(f'<button type="button" role="tab" class="ft f-{k}" data-f="{k}" aria-selected="{"true" if i == 0 else "false"}">{FIELD_NAME[k]}</button>'
                   for i, (k, _) in enumerate(panels))
    pans = "".join(f'<div class="fpanel f-{k}" role="tabpanel" data-f="{k}"><p class="fp-head"><span class="dd-field f-{k}">{FIELD_NAME[k]}</span></p>{h}</div>' for k, h in panels)
    js = """<script>(function(){document.querySelectorAll('.ftabs').forEach(function(box){var bs=box.querySelectorAll('[role=tab]'),ps=box.querySelectorAll('[role=tabpanel]');
function show(f,push){if(!box.querySelector('[role=tab][data-f="'+f+'"]'))f=bs[0].dataset.f;bs.forEach(function(b){b.setAttribute('aria-selected',b.dataset.f===f?'true':'false')});
ps.forEach(function(p){p.hidden=p.dataset.f!==f});box.classList.add('js');if(push){var u=new URL(location.href);u.searchParams.set('f',f);history.replaceState(null,'',u)}}
box.addEventListener('click',function(e){var b=e.target.closest('[role=tab]');if(b)show(b.dataset.f,true)});show(new URLSearchParams(location.search).get('f')||'',false)})})();</script>"""
    return f'<div class="ftabs"><div class="ft-list" role="tablist" aria-label="{label}">{tabs}</div>{pans}</div>', js


def ai_buy(r, what="講座の中身"):
    """「月額1,480円で、AIに答えを聞く」＝サットAIのページへ（2026-12-18 佐藤さんの指示。前は会員の登録へ。見放題のボタンとは別の場所に置く）"""
    return (f'<a class="ai-buy" href="{r}ai/"><span class="ai-buy-ico" aria-hidden="true">{ico("help")}</span>'
            f'<span><b>月額{PLAN_PRICE:,}円で、AIに答えを聞く</b><small>わからないことは、{what}をもとにサットAIがその場で出典つきで答えます</small></span><em>サットAIに聞く →</em></a>')


def plan_cta(r, label):
    """いちばん下の、見放題のボタン1つ"""
    items = "・".join(PLAN_INCLUDES)
    return (f'<section class="ab-sec lt-cta"><div class="wrap"><a class="btn gold big" href="{r}my/plan/">{label}</a>'
            f'<p>{items}が、月額{PLAN_PRICE:,}円（税込）ですべて使えます。いつでも解約できます。</p></div></section>')


def course_paces(o):
    """講座の紹介ページの場所 → 学習の目安（scripts/study_time.py）"""
    out = {"courses/sdb/": study_time.sdb(o), "career/intro/": study_time.career(career_intro.STEPS)}
    for k in _CERTS:
        v = study_time.certs_course(k)
        if v:
            out[f"courses/{k}/"] = v
    for k, c in _FIELD_COURSES.items():
        out[f"courses/{k}/"] = study_time.field_course(c)
    return out


def lt_card(r, u, t, st, desc="", wait="", pace=None):
    if u:
        pc = f'<span class="lt-pace">{esc(study_time.short(pace))}</span>' if pace else ""
        return (f'<a class="lt-card" href="{r}{u}"><span class="lt-st">{esc(st)}</span><b>{esc(t)}</b>'
                f'{f"<p>{esc(desc)}</p>" if desc else ""}{pc}<em>くわしく見る →</em></a>')
    w = f'<a class="lt-wait" href="{r}waitlist/?p={wait}">できたら知らせてもらう →</a>' if wait else ""
    return f'<div class="lt-card soon"><span class="lt-st">{esc(st)}</span><b>{esc(t)}</b>{f"<p>{esc(desc)}</p>" if desc else ""}{w}</div>'


def lab_top():
    """衛星データ解析のトップ（lab/。2026-12-19 佐藤さんの指示。学ぶとは別のメニュー）。公開中のツール"""
    path = "lab/index.html"; r = rel(path)
    rows = ANALYSIS_MENU[0][1]
    cards = "".join(lt_card(r, u, t, "無料・登録なし" if u else st, ANALYSIS_DESC.get(u, "")) for u, t, st in rows if u)
    body = ab_hero(r, "Analysis", "衛星データを、<br>自分の手で解析する。",
                   "地図で範囲を選ぶと、無料で公開されている衛星データをブラウザの中で解析します。登録なし・無料の学習用のツールです。") + f"""
<section class="ab-sec"><div class="wrap"><p class="eyebrow">Tools</p><h2>解析のツール</h2>
<p class="ab-sub">結果は決まった手順での推定で、現地で確かめたものではありません。避難や救助の判断には使わず、自治体と気象庁の情報に従ってください。</p>
<div class="lt-cards">{cards}</div>
<p class="lt-note">解析のしくみをコードから学ぶときは、<a href="{r}courses/analysis/">衛星データ解析エンジニア講座（超入門）</a>へ。結果の読み方は<a href="{r}ai/">サットAI</a>に聞けます。</p></div></section>"""
    pub_page(path, "衛星データ解析　浸水域などを無料で解析する学習用のツール",
             "地図で範囲を選ぶと、Sentinel-1・Sentinel-2 などの無料の衛星データをブラウザの中で解析します。浸水域・新しい建物・植物・焼け跡・水域と雪・降灰域・田植えと稲・土地の使われ方・地面の動き（InSAR）。登録なし・無料。",
             body, "lab/", page="labtop")


def learn_top(o):
    """学ぶのトップ（courses/）。上は「私たちについて」と同じ帯。一言と見放題 → はじめての方へ → 4分野のタブ → AI に聞く → 分野をまたぐ講座 → 目的から選ぶ → 見放題のボタン"""
    path = "courses/index.html"; r = rel(path)
    desc = {f"courses/{k}/": c["card"] for k, c in _CERTS.items()} | COURSE_DESC
    paces = course_paces(o)
    groups = dict(LEARN_MENU)
    panels = []
    for k, _ in FIELDS:
        cards = "".join(lt_card(r, u, t, st, desc.get(u, ""), "" if u else FIELD_WAIT[k], paces.get(u)) for u, t, st in groups[k])
        panels.append((k, f'<p class="fp-lead">{FIELD_LEAD[k]}</p><div class="lt-cards">{cards}</div>'))
    tabs, js = field_tabs(panels, "分野")
    cross = "".join(lt_card(r, u, t, st, desc.get(u, ""), pace=paces.get(u)) for u, t, st in groups["cross"])
    purposes = [("courses/sdb/", "サテライトデータビジネス検定に合格したい", "検定対策講座"),
                ("courses/marketer/", "仕事で衛星データを使いたい・買いたい", "衛星データビジネス活用講座"),
                ("courses/analysis/", "自分でコードを書いて解析したい", "衛星データ解析エンジニア講座"),
                ("courses/satdev-basic/", "衛星を作る仕事・衛星開発の流れを知りたい", "衛星開発の基礎講座"),
                ("courses/space-transport/", "ロケットの打ち上げや軌道上サービスの仕事を知りたい", "宇宙輸送の技術とビジネス講座"),
                ("career/intro/", "宇宙業界に転職したい", "宇宙業界の仕事入門"),
                ("exam/", "学んだことを名刺や履歴書に書きたい", "試験情報と、独自資格（SD認定）")]
    prow = "".join(f'<a href="{r}{u}"><span>{esc(q)}</span><b>{esc(a)} →</b></a>' for u, q, a in purposes)
    start = [("learn/#quiz", "10問力試し", "無料・約5分・登録なし", "6科目から10問。どの章から始めるとよいかが分かります。"),
             ("career/intro/", "宇宙業界の仕事入門", "無料・6ステップ", "業界の地図と仕事の種類から。転職を考えている方の最初の一歩に。")]
    shtml = "".join(f'<a class="lt-start" href="{r}{u}"><span class="lt-st free">{esc(m)}</span><b>{esc(t)}</b><p>{esc(d)}</p></a>' for u, t, m, d in start)
    body = ab_hero(r, "Learn", "衛星を、<br>仕事の判断に使える力へ。",
                   "観測・測位・通信・気象。衛星の4つの分野の講座を、ここから選べます。",
                   f'<p class="lt-price">月額<b>{PLAN_PRICE:,}</b>円で<em>全講座見放題</em></p>', team=True) + f"""
<section class="ab-sec"><div class="wrap"><p class="eyebrow">Start here</p><h2>はじめての方は、ここから</h2>
<p class="ab-sub"><b>{study_time.COPY}</b>に。どの講座も、1つ5〜10分ほどの短い単位で進みます。講座ごとに、1日15分なら何日で一通り終わるかを書いています。</p>
<div class="lt-starts">{shtml}</div></div></section>
<section class="ab-sec alt" id="fields"><div class="wrap"><p class="eyebrow">4 fields</p><h2>4つの分野から選ぶ</h2>
<p class="ab-sub">分野を押すと、その分野の講座に切り替わります。どの講座も第1章は無料で、ログインしなくても読めます。</p>
{tabs}
{ai_buy(r)}</div></section>
<section class="ab-sec" id="certs"><div class="wrap"><p class="eyebrow">Across fields</p><h2>分野をまたいで学ぶ</h2>
<div class="lt-cards two">{cross}</div>
<p class="lt-note">衛星データビジネス活用講座と衛星データ解析エンジニア講座は、当社（Satellite to Decision、Spacify合同会社が運営）独自の資格（SD認定）の講座です。合格者は名刺や履歴書に「SD認定」と書けます。サテライトデータビジネス検定とは別のものです。</p></div></section>
<section class="ab-sec alt" id="routes"><div class="wrap"><p class="eyebrow">Purpose</p><h2>目的から選ぶ</h2>
<div class="lt-purpose">{prow}</div></div></section>
{plan_cta(r, f"月額{PLAN_PRICE:,}円で全講座を見放題にする")}
{js}"""
    pub_page(path, "学ぶ　衛星の観測・測位・通信・気象の講座", "衛星を軸に。観測・測位・通信・気象の4分野の講座（地球観測の基礎、衛星測位〔GNSS・みちびき〕の基礎、測位ビジネス活用、衛星通信の基礎、衛星通信ビジネス活用、気象衛星の基礎、気象データ活用、衛星開発の基礎、宇宙輸送の技術とビジネス、データセンター衛星の基礎、サテライトデータビジネス検定 対策講座、衛星データ解析エンジニア講座、衛星データビジネス活用講座、宇宙業界の仕事入門）。月額1,480円で全講座見放題。10問力試しと第1〜2章は無料。", body, "courses/")


def business_hero(r):
    """法人の方へ（business/）の最初の画面。2026-12-17 佐藤さん「デザインUXが悪いから、デザイン変えて」。
    左に見出しと2つのボタン（見積もり・要件の相談）、右に担当者の画面のイメージ（ご利用イメージ。実在の会社・数字ではない）、下に運営・監修の帯。スマホは縦1列"""
    rows = "".join(f'<li><span>受講者 {n}</span><i><b style="width:{w}%"></b></i><em>{s}ステップ</em></li>'
                   for n, w, s in (("A", 86, 82), ("B", 64, 61), ("C", 41, 39), ("D", 23, 22)))
    return f"""<section class="bz-hero"><div class="bz-earth" aria-hidden="true"></div>{ORBIT}<div class="wrap bz-hero-in">
<div class="bz-copy">
<div class="crumbs"><a href="{r}">トップ</a><span>›</span>法人の方へ</div>
<p class="bz-eyebrow">For Organizations</p>
<h1>衛星データを、<br><em>チームの共通言語</em>に。</h1>
<p class="bz-lead">社内に教えられる先輩がいなくても、部署のみんなが同じ物差しで衛星データを読み、判断できるように。講座のチームライセンスから研修、説明用の資料、PoCと事業者選びの相談まで、部署や団体でまとめて使えます。</p>
<div class="bz-ctas">
<a class="bz-btn gold" href="#quote"><span><small>見積書をメールでお送りします</small>お見積もりを依頼する</span><b aria-hidden="true">→</b></a>
<a class="bz-btn out" href="#rfp"><span><small>衛星データで調べたいことがある方へ</small>要件（RFI・RFP）を相談する</span></a>
</div>
<ul class="bz-checks"><li>見積書・請求書・領収書</li><li>請求書払い（銀行振込）</li><li>事業者から紹介料を受け取らない</li></ul>
</div>
<div class="bz-vis" aria-hidden="true">
<img class="bz-sat" src="{r}assets/sats/landsat.webp" alt="" width="640" height="400" loading="eager">
<div class="bz-chip">担当者の画面で<b>進み具合が見える</b>受講者を足すのも担当者だけで</div>
<div class="bz-card"><p class="bz-card-h">チームの進み具合<span>ご利用イメージ</span></p><p class="bz-card-t">〇〇部　受講者 8名</p><ul>{rows}</ul></div>
</div>
</div>
<div class="bz-team"><div class="wrap">{team_band(r)}</div></div>
</section>"""


def business_body(r):
    """法人の方へ（business/）の本文。2026-12-18 佐藤さんが案B（3つのプランで選ぶ）に決めた（「これでいこう」）。
    順は 3つのプラン（学ぶ・伝える・進める。料金表のように横に並べる） → 要件の相談（会員プランに含む） → 自治体 → どれを選べばよいか（比べる表）
    → ご依頼から始まるまで（流れ・書類） → よくあるご質問 → お見積もりの依頼（プランを選んで、会社名・メール・人数と時期を書くだけ）。
    フォームは quote_requests に、選んだプランの品目（PLANS の sku）と、プラン名を頭に付けたご要望を送る。料金は受験料のほか個別にお見積もり。
    飛び先 #g1（伝える）・#g2（学ぶ）・#g3（進める）・#rfp・#services・#municipal・#prices・#paperwork・#quote は、トップのタブやほかのページから使うので変えない"""
    E = html.escape
    d = json.loads((ROOT / "data" / "business-prices.json").read_text(encoding="utf-8"))
    P = {p["sku"]: p for p in d["price"]}
    # (id, 飛び先, 英字, 名前, だれに, 一言, 中身, 単位, 時期, おすすめ, 見積もりに入れる品目)
    PLANS = [
        ("learn", "g2", "Learn", "チームで学ぶ", "社内に教えられる人がいない部署に",
         "まず全員が同じ言葉で話せるように。講座を人数分そろえ、進み具合を担当者が見ます。",
         ["チームライセンス（全講座・サットAI・業界別レポート）", "担当者の画面で進み具合（終えたステップの数・最後に学んだ日・模擬試験の最高点）を見る",
          "社内勉強会パッケージ（台本・スライド・ワークシート・確認テスト）", "当社独自の資格（SD認定）の団体受験（1人1,000円・税込）"],
         "最低5席から", "これから学び始めるとき", False, [("sdb_license_monthly", 5), ("study_pack", 1)]),
        ("explain", "g1", "Explain", "社内に伝える", "上司や関係部署に説明しなければならない方に",
         "稟議や提案の場で使える資料と、講師つきの研修で、社内の理解をそろえます。",
         ["説明用スライド素材（改変可・社内利用）", "提案書・比較表・発注仕様書のテンプレートと添削",
          "業界別レポートの法人版（社内公開可）", "法人研修（講師つき・オンラインのみ）"],
         "1社・1文書・1回から", "会議や稟議が控えているとき", True,
         [("slide_kit", 1), ("template_review", 1), ("report_corp", 1), ("corp_training", 1)]),
        ("advance", "g3", "Advance", "導入を進める", "PoCや事業者選びが始まった方に",
         "計画に第三者の目を入れ、事業者選びと要件づくりに伴走します。決めるのは貴社です。",
         ["PoC設計レビュー（書面のコメントと60分の打ち合わせ）", "顧問契約（月1回の定例）か、法人の顧問チャット",
          f'ベンダー選定支援（事業者から紹介料は受け取りません。<a href="{r}about/#policy">中立性の方針</a>）', "要件の相談（RFI・RFP。会員プランに含む）"],
         "1件・1か月から", "PoCの計画から事業者を決めるまで", False,
         [("poc_review", 1), ("retainer", 1), ("vendor_selection", 1)]),
    ]
    cols = ""
    for pid, anchor, en, name, who, lead, items, unit, when, rec, _ in PLANS:
        li = "".join(f"<li>{x}</li>" for x in items)
        cols += (f'<article class="pk{" rec" if rec else ""}" id="{anchor}">{"<span class=pk-rec>おすすめ</span>" if rec else ""}'
                 f'<p class="pk-en">{en}</p><h3>{name}</h3><p class="pk-who">{who}</p><p class="pk-lead">{lead}</p><ul>{li}</ul>'
                 f'<dl><div><dt>単位</dt><dd>{unit}</dd></div><div><dt>時期</dt><dd>{when}</dd></div></dl>'
                 f'<a class="pk-btn" href="#quote" data-plan="{pid}">「{name}」で見積もる</a></article>')
    rows = [("こんなときに", "教えられる人がいない", "説明・稟議が控えている", "PoC・事業者選びが始まった"),
            ("動く人", "受講者の全員", "担当者と上司", "担当者（当社が伴走）"),
            ("届くもの", "講座・進み具合・団体受験", "資料・添削・研修", "コメント・比較表・要件書"),
            ("組み合わせ", "「社内に伝える」と一緒に", "「チームで学ぶ」と一緒に", "「社内に伝える」と一緒に")]
    tbl = "".join(f"<tr><th>{a}</th><td>{b}</td><td>{c}</td><td>{e}</td></tr>" for a, b, c, e in rows)
    def yen(v):
        return f"{v:,}円（税込）" if isinstance(v, int) else E(str(v))
    plist = "".join(f'<li><b>{E(p["item"])}</b><span>{yen(p["price"])}　単位　{E(p["unit"])}</span></li>' for p in d["price"])
    terms = "".join(f"<li>{E(x)}</li>" for x in d["terms"] if "freee" not in x)
    faq = [("いくらかかりますか", "独自資格の団体受験（1人1,000円・税込）のほかは、人数・期間・内容をうかがって個別にお見積もりします。見積書は担当者が確かめてからメールでお送りし、有効期限は発行から30日です。"),
           ("プランをまたいで頼めますか", "はい。3つのプランは入り方の目安です。品目は自由に組み合わせられます。ご要望の欄に書いてください。"),
           ("請求書払いはできますか", "できます。前払いで、カード（Stripe）か請求書払い（発行から30日以内に銀行振込、振込手数料はお客様）です。入金を確かめてから提供を始めます。"),
           ("見積書・請求書・領収書は出せますか", f'出せます。どれも会社名・団体名の宛名で、PDF をメールでお送りします。稟議や経費精算で決まった書式（宛名、但し書き、発行日など）は、ご要望の欄にお書きください。個人で申し込んだ会員プランを会社の経費にするときは、<a href="{r}contact/?kind=paperwork">お問い合わせ</a>からご依頼ください。'),
           ("訪問の研修はありますか", "研修はオンラインのみです。講師なしで社内の方が進める勉強会パッケージもあります。"),
           ("特定の事業者を勧められませんか", f'勧めません。事業者から紹介料などのお金は受け取りません（<a href="{r}about/#policy">中立性の方針</a>）。'),
           ("調査そのもの（受託調査）は頼めますか", '当社では行っていません。調べたいことは<a href="#rfp">要件の相談</a>から、解析事業者に取り次ぎます。')]
    faq_html = "".join(f"<details><summary>{q}</summary><p>{a}</p></details>" for q, a in faq)
    steps = "・".join(s["title"] for s in rfp.STEPS)
    radios = "".join(f'<label><input type="radio" name="q-plan" value="{pid}"{" checked" if i == 0 else ""}> {name}</label>' for i, (pid, _, _, name, *_rest) in enumerate(PLANS))
    radios += '<label><input type="radio" name="q-plan" value="muni"> 自治体の職員研修</label><label><input type="radio" name="q-plan" value="none"> まだ決めていない</label>'
    plan_js = json.dumps({pid: {"name": name, "items": [s for s, _ in its if s in P], "qty": {s: q for s, q in its}}
                          for pid, _, _, name, *_r, its in PLANS} | {"muni": {"name": "自治体の職員研修", "items": ["municipal_training"], "qty": {}},
                                                                     "none": {"name": "まだ決めていない", "items": [], "qty": {}}}, ensure_ascii=False)
    # ほかのページのボタン（業界別レポートの法人版・団体受験など）から来たとき、押したものがフォームに選ばれているように（2026-12-18 成長の打ち手）。
    # business/?plan=<プラン>&item=<品目>&about=<業界など>#quote
    item_js = json.dumps({s: p["item"] for s, p in P.items() if "停止" not in str(p["price"])}, ensure_ascii=False)

    return f"""<div class="pk-band" id="services"><div class="wrap">
<p class="bz-kicker">Plans</p><h2 class="bz-h">3つの入り方から選ぶ</h2>
<p class="bz-sub">目的に近いものを1つ選んでください。品目はあとから足したり外したりできます。料金は独自資格の団体受験（1人1,000円・税込）のほか、個別にお見積もりします。</p>
<div class="pk-grid">{cols}</div>
</div></div>
<div class="wrap pk-main">
<section class="pk-rfp" id="rfp"><div class="pk-rfp-t"><span class="pk-badge">会員プランに含む</span>
<h3>衛星データで調べたいことがあるが、だれに何を頼めばよいか分からないときは</h3>
<p>要件を6つのステップ（{E(steps)}）で入れると、当社が整えて見立てをお返しし、ご希望があればデータ提供事業者・解析事業者に取り次ぎます。会社名・部署・ご担当者は受注側に見せません。月額会員のお客様は何度でも相談できます。</p></div>
<a class="pk-btn gold" href="{r}business/rfp/">要件を入れて相談する（RFI・RFP）</a></section>
<section class="pk-muni" id="municipal"><div><h3>自治体の職員研修パッケージ</h3>
<p>防災、農業、インフラ、固定資産の調査、不法投棄の見つけ出しなど、自治体で衛星データが使われた事例から、職員の方が「自分の課の業務にどう使えるか」を考えられる研修のセットです。講座ライセンス（人数分・1年）、<a href="{r}articles/industry/public/">国・自治体の活用事例</a>を選んだ事例集、研修キット（90分×2回の研修案・ワークシート・確認テスト10問）が入ります。講師の派遣はありません。</p></div>
<a class="pk-btn line" href="#quote" data-plan="muni">自治体のパッケージで見積もる</a></section>
<section class="pk-sec"><p class="bz-kicker">Compare</p><h2 class="bz-h">どれを選べばよいか</h2>
<div class="pk-tw"><table class="pk-t"><thead><tr><th></th><th>チームで学ぶ</th><th class="rec">社内に伝える</th><th>導入を進める</th></tr></thead><tbody>{tbl}</tbody></table></div></section>
<section class="pk-sec" id="paperwork"><p class="bz-kicker">How it works</p><h2 class="bz-h">ご依頼から始まるまで</h2>
<ol class="pk-steps"><li><b>1</b>下のフォームで送る<span>プランと人数・時期を書くだけ</span></li><li><b>2</b>見積書がメールで届く<span>担当者が確かめてからお送りします。有効期限は30日</span></li><li><b>3</b>注文書か承諾のメール<span>見積書への承諾のメールで注文になります</span></li><li><b>4</b>前払いのあと開始<span>カードか請求書払い。見積書・請求書・領収書を発行できます</span></li></ol></section>
<section class="pk-sec" id="faq"><p class="bz-kicker">FAQ</p><h2 class="bz-h">よくあるご質問</h2><div class="pk-faq">{faq_html}
<details id="prices"><summary>品目と単位の一覧・お支払いの条件</summary><ul class="pk-plist">{plist}</ul><ul class="pk-terms">{terms}</ul></details></div></section>
<section class="pk-quote" id="quote"><h2>お見積もりの依頼</h2><p>選んだプランと、おおよその人数・時期を書いて送るだけです。担当者が内容を確かめて、見積書をメールでお送りします。品目の細かい指定は要りません。</p>
<form class="form pk-form" id="qf" novalidate>
<fieldset class="f"><legend>プラン</legend><div class="pk-radios">{radios}</div></fieldset>
<div class="pk-2">
<div class="f" data-need="1"><label for="q-company">会社名・団体名<span class="req">必須</span></label><input type="text" id="q-company" autocomplete="organization" maxlength="200"><p class="err">会社名・団体名を入れてください。</p></div>
<div class="f" data-need="email"><label for="q-email">メールアドレス（会社・団体のもの）<span class="req">必須</span></label><input type="email" id="q-email" autocomplete="email" maxlength="200"><p class="err">メールアドレスの形を確かめてください。</p></div>
<div class="f"><label for="q-name">ご担当者のお名前<span class="opt">任意</span></label><input type="text" id="q-name" autocomplete="name" maxlength="100"></div>
<div class="f"><label for="q-org">種類</label><select id="q-org"><option value="company">会社</option><option value="municipality">自治体</option><option value="university">大学</option><option value="kosen">高専</option><option value="other">その他の団体</option></select></div>
</div>
<div class="f"><label for="q-msg">人数・時期・ご要望<span class="opt">任意</span></label><textarea id="q-msg" maxlength="4000" placeholder="例　営業企画部の8名で、来月から半年。団体受験も考えています"></textarea></div>
<div class="f"><label for="q-pay">お支払い</label><select id="q-pay"><option value="invoice">請求書払い</option><option value="card">カード</option></select></div>
<div class="hp" aria-hidden="true"><label for="q-web">この欄は空のままにしてください</label><input type="text" id="q-web" tabindex="-1" autocomplete="off"></div>
<div class="f agree" data-need="agree"><input type="checkbox" id="q-agree"><label for="q-agree"><a href="{r}privacy/" target="_blank">プライバシーポリシー</a>に同意して送信します<span class="req">必須</span></label><p class="err" style="flex-basis:100%">同意のチェックを入れてください。</p></div>
<button class="btn" type="submit" id="q-send">見積りを依頼する</button>
<p class="err" id="q-fail" role="alert" style="margin-top:10px">送信できませんでした。時間をおいてもう一度お試しいただくか、<a href="{r}contact/">お問い合わせ</a>からお送りください。</p>
</form>
<div class="done-box" id="q-done" role="status" tabindex="-1"><h2 style="margin-top:0;font-size:19px">依頼を受け付けました</h2><p>担当者が内容を確かめて、ご入力のメールアドレスに見積書をお送りします。</p></div>
</section>
</div>
<script>
(function(){{
  var $ = function(i){{ return document.getElementById(i); }};
  var form = $("qf"), SB = "https://zwzmcagvyjtxgtvegcxn.supabase.co", KEY = "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8";
  var PLANS = {plan_js}, ITEMS = {item_js};
  var pre = new URLSearchParams(location.search), want = pre.get("item") || "", about = (pre.get("about") || "").replace(/[<>"']/g, "").slice(0, 60);
  var p0 = form.querySelector('input[name="q-plan"][value="' + (pre.get("plan") || "").replace(/[^a-z]/g, "") + '"]');
  if (p0) p0.checked = true;
  if (!ITEMS.hasOwnProperty(want)) want = "";
  if (want) $("q-msg").value = (about ? ITEMS[want].replace(/（[^）]*）$/, "") : ITEMS[want]) + (about ? "（" + about + "）" : "") + "について\\n";
  else if (about) $("q-msg").value = about + "について\\n";  // 品目の無い入口（要件の相談の鍵の画面など）
  // プランのボタンを押すと、下のフォームのプランが選ばれる
  document.querySelectorAll("[data-plan]").forEach(function(b){{
    b.addEventListener("click", function(){{ var x = form.querySelector('input[name="q-plan"][value="' + b.getAttribute("data-plan") + '"]'); if (x) x.checked = true; }});
  }});
  form.addEventListener("submit", function(e){{
    e.preventDefault();
    if ($("q-web").value) return;
    var bad = false;
    form.querySelectorAll("[data-need]").forEach(function(f){{
      var k = f.getAttribute("data-need"), el = f.querySelector("input,textarea"), ok = true;
      if (k === "1") ok = el.value.trim() !== "";
      if (k === "email") ok = /^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(el.value.trim());
      if (k === "agree") ok = el.checked;
      f.classList.toggle("bad", !ok); if (!ok) bad = true;
    }});
    if (bad) {{ var f1 = form.querySelector(".bad input"); if (f1) f1.focus(); return; }}
    var pick = form.querySelector('input[name="q-plan"]:checked'), plan = PLANS[pick ? pick.value : "none"];
    var items = plan.items.map(function(s){{ var it = {{sku: s}}; if (s === "advisory") it.months = 1; else it.qty = plan.qty[s] || 1; return it; }});
    if (want && plan.items.indexOf(want) < 0) items.unshift({{sku: want, qty: 1}});
    var msg = "プラン　" + plan.name + ($("q-msg").value.trim() ? "\\n" + $("q-msg").value.trim() : "");
    var b = $("q-send"); b.disabled = true; b.textContent = "送信しています…"; $("q-fail").style.display = "none";
    fetch(SB + "/rest/v1/quote_requests", {{method: "POST", headers: {{apikey: KEY, "Content-Type": "application/json", Prefer: "return=minimal"}},
      body: JSON.stringify({{company: $("q-company").value.trim(), org_type: $("q-org").value, contact_name: $("q-name").value.trim() || null,
        contact_email: $("q-email").value.trim(), items: items, payment: $("q-pay").value, message: msg}})
    }}).then(function(res){{
      if (!res.ok) throw new Error(res.status);
      form.style.display = "none"; var x = $("q-done"); x.style.display = "block"; x.focus();
    }}).catch(function(){{ b.disabled = false; b.textContent = "見積りを依頼する"; $("q-fail").style.display = "block"; }});
  }});
}})();
</script>"""


def ask_body(r):
    """無料の質問（AI が答える）。questions 表に入り、非公開のリポジトリの定期処理が回答をメールで返す"""
    return f"""<div class="panel" style="margin-bottom:14px"><b>その場で答えがほしいときは、<a href="{r}ai/">サットAIに聞く</a></b>（チャット）。講座と活用事例の内容をもとに、出典つきですぐに答えます。無料の登録で3回まで無料、会員の方は続けて使えます。このページは、AI が答えたあとに別の AI が点検し、メールでお送りする受け口です。</div>
<div class="panel" style="border-left:4px solid var(--gold)"><b>AI がお答えします。</b> 講座や検定の勉強についての質問に、Claude（Anthropic の AI）が講座の本文と公開の資料をもとに答え、別の AI が誤りがないかを点検してから、ご入力のメールアドレスにお送りします（通常1日以内）。回答には根拠のページを付けます。AI が自信を持てない質問、特定の会社や製品のおすすめ、法律や契約のご相談は、AI では答えず、運営者がお返事します。</div>
<form class="form" id="af" novalidate style="margin-top:22px">
  <div class="f" data-need="email"><label for="a-email">メールアドレス<span class="req">必須</span></label><input type="email" id="a-email" autocomplete="email" maxlength="200"><p class="help">回答はこのアドレスに送ります。</p><p class="err">メールアドレスの形を確かめてください（たとえば name@example.com）。</p></div>
  <div class="f"><label for="a-topic">質問の種類</label><select id="a-topic"><option value="study" selected>講座の内容・勉強のしかた</option><option value="exam">検定の試験について</option><option value="course">講座の使い方・料金</option><option value="other">その他</option></select></div>
  <div class="f" data-need="1"><label for="a-body">質問<span class="req">必須</span></label><textarea id="a-body" maxlength="2000"></textarea><p class="help">講座の章やステップについての質問は、その番号を添えてください。お名前や会社名など、個人や会社が分かることは書かないでください。</p><p class="err">質問を入れてください（5文字以上）。</p></div>
  <div class="hp" aria-hidden="true"><label for="a-web">この欄は空のままにしてください</label><input type="text" id="a-web" tabindex="-1" autocomplete="off"></div>
  <div class="f agree" data-need="agree"><input type="checkbox" id="a-agree"><label for="a-agree">AI が回答を作ることと、<a href="{r}privacy/" target="_blank">プライバシーポリシー</a>に同意して送信します<span class="req">必須</span></label><p class="err" style="flex-basis:100%">同意のチェックを入れてください。</p></div>
  <button class="btn" type="submit" id="a-send">質問を送る</button>
  <p class="err" id="a-fail" role="alert" style="margin-top:10px">送信できませんでした。時間をおいてもう一度お試しいただくか、<a href="{r}contact/">お問い合わせ</a>からお送りください。</p>
</form>
<div class="done-box" id="a-done" role="status" tabindex="-1"><h2 style="margin-top:0;font-size:19px">質問を受け付けました</h2><p>回答は、ご入力のメールアドレスにお送りします（通常1日以内）。届かないときは、迷惑メールのフォルダもご確認ください。</p></div>
<p style="font-size:13.5px;margin-top:18px">業務での衛星データの使い方など、踏み込んだ相談は<a href="{r}ai/">サットAIに聞く</a>（会員プランに含む）をお使いください。法人の顧問は<a href="{r}business/">法人の方へ</a>からお見積もりします。</p>
<p style="color:var(--muted);font-size:13px;margin-top:18px">試験の日程や申し込みの最新の情報は、<a href="{OFFICIAL}" target="_blank" rel="noopener">検定の公式サイト</a>でご確認ください。</p>
<script>
(function(){{
  var $ = function(i){{ return document.getElementById(i); }};
  var form = $("af"), SB = "https://zwzmcagvyjtxgtvegcxn.supabase.co", KEY = "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8";
  var pre = new URLSearchParams(location.search);
  if (/^(study|exam|course|other)$/.test(pre.get("topic") || "")) $("a-topic").value = pre.get("topic");
  var ref = (pre.get("ref") || "").replace(/[^\w\u3040-\u30ff\u4e00-\u9fff ー-]/g, "").slice(0, 60);
  if (ref) $("a-body").value = "【" + ref + "】の内容について\\n";
  form.addEventListener("submit", function(e){{
    e.preventDefault();
    if ($("a-web").value) return;
    var bad = false;
    form.querySelectorAll("[data-need]").forEach(function(f){{
      var k = f.getAttribute("data-need"), el = f.querySelector("input,textarea"), ok = true;
      if (k === "1") ok = el.value.trim().length >= 5;
      if (k === "email") ok = /^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(el.value.trim());
      if (k === "agree") ok = el.checked;
      f.classList.toggle("bad", !ok); if (!ok) bad = true;
    }});
    if (bad) return;
    var b = $("a-send"); b.disabled = true; b.textContent = "送信しています…"; $("a-fail").style.display = "none";
    fetch(SB + "/rest/v1/questions", {{method: "POST", headers: {{apikey: KEY, "Content-Type": "application/json", Prefer: "return=minimal"}},
      body: JSON.stringify({{email: $("a-email").value.trim(), topic: $("a-topic").value, body: $("a-body").value.trim()}})
    }}).then(function(res){{
      if (!res.ok) throw new Error(res.status);
      form.style.display = "none"; var x = $("a-done"); x.style.display = "block"; x.focus();
    }}).catch(function(){{ b.disabled = false; b.textContent = "質問を送る"; $("a-fail").style.display = "block"; }});
  }});
}})();
</script>"""


def build_ai():
    """サイトの内容で答える AI チャット（2026-12-14 佐藤さんの依頼。画面は assets/ai.js・ai.css、回答は Edge Function ai-chat、表は supabase/ai.sql）。
    よくあるチャットの形（左に履歴、真ん中に会話、下に入力欄）。ログイン（無料の登録）で3回まで無料、会員は続けて使える"""
    path = "ai/index.html"; r = rel(path)
    t, d = "サットAI（衛星データのことを AI に聞く）", "衛星データ・宇宙ビジネス・サテライトデータビジネス検定の疑問に、講座と活用事例の内容をもとに サットAI がその場で答えます。出典つき。無料の登録で3回まで無料。"
    write(path, head(t, d, r, f'<link rel="stylesheet" href="{r}assets/ai.css">\n') + f"""<body class="ai-app ai-empty" data-page="ai" data-root="{r}">
<div class="ai">
<aside class="ai-side" aria-label="会話の履歴">
  <div class="ai-side-top"><a class="ai-brand" href="{r}">{LOGO}<span><b>{SITE_NAME}</b><small>サットAI</small></span></a></div>
  <button type="button" class="ai-newbtn" id="ai-new">{ico('note')}新しいチャット</button>
  <div class="ai-threads" id="ai-threads"></div>
  <div class="ai-side-foot">
    <nav><a href="{r}my/">学習ページ</a><a href="{r}learn/#glossary">用語集</a><a href="{r}courses/">講座一覧</a><a href="{r}my/plan/">会員プラン</a></nav>
    <div class="ai-acct" id="ai-acct"></div>
  </div>
</aside>
<div class="ai-scrim"></div>
<main class="ai-main">
  <header class="ai-top">
    <button type="button" class="ai-icon-btn" id="ai-menu" aria-label="会話の履歴を開く">{ico('menu')}</button>
    <a class="ai-brand" href="{r}">{LOGO}<span><b>サットAI</b></span></a>
    <button type="button" class="ai-icon-btn" id="ai-new2" aria-label="新しいチャット">{ico('note')}</button>
  </header>
  <div class="ai-scroll" id="ai-scroll"><div class="ai-log" id="ai-log" aria-live="polite"></div></div>
  <div class="ai-foot">
    <div class="ai-ctx">
    <div class="ai-agent">
      <button type="button" class="ai-agent-btn" id="ai-agent-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="ai-modes" title="相談の種類を変える"><span id="ai-agent-name">総合</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>
      <div class="ai-agent-menu" id="ai-modes" role="menu" aria-label="相談の種類" hidden></div>
    </div>
    <div class="ai-about" id="ai-about" hidden></div>
    <div class="ai-about ai-doc" id="ai-doc" hidden></div>
    </div>
    <form class="ai-form" id="ai-form">
      <button type="button" class="ai-attach" id="ai-attach" aria-label="資料を添付する" title="資料を添付する（PDF・Word・テキスト）"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.5l-8.4 8.4a5 5 0 0 1-7.1-7.1l8.8-8.8a3.3 3.3 0 0 1 4.7 4.7l-8.8 8.8a1.7 1.7 0 0 1-2.4-2.4l8.1-8.1"/></svg></button>
      <input type="file" id="ai-file" accept=".pdf,.docx,.txt,.md,.csv,.tsv,.json,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/csv" hidden>
      <label for="ai-input" class="sr-only" style="position:absolute;left:-9999px">質問</label>
      <textarea id="ai-input" rows="1" maxlength="2000" placeholder="衛星データや検定のことを質問する" enterkeyhint="send"></textarea>
      <button type="submit" class="ai-send" id="ai-send" aria-label="送る" title="送る" disabled><svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg><svg class="stop" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2"/></svg></button>
    </form>
    <p class="ai-fine"><span id="ai-quota"></span><span>AI の回答は誤ることがあります。出典で確かめてください。添付の資料は保存しません。<a href="{r}privacy/#ai">送る情報</a></span></p>
  </div>
</main>
</div>
<script src="{r}assets/store.js"></script>
<script src="{r}assets/sync.js"></script>
<script src="{r}assets/ai.js"></script>
</body></html>
""")


# 紹介パートナー（アフィリエイト）プログラムの説明（2026-12-14 佐藤さん「アフィリエイタープログラムの解説ページを作って」）。
# 率は supabase/affiliate.sql の affiliate_settings と合わせる（変えたら両方直す）。画面は assets/partner.js、送金は Edge Function affiliate
AFF = {"intro": 50, "intro_months": 3, "rate": 15, "hold": 14, "discount": 10, "days": 60}


def partner_body(r):
    a = AFF
    ex = lambda yen, pct: f"{yen * pct // 100:,}円"
    return f"""<div class="prose">
<p>宇宙や衛星データ、宇宙業界の仕事について発信している方へ。{SITE_NAME}の講座を、あなたの読者・視聴者に紹介していただくプログラムです。あなたの紹介のリンクやコードから講座などが購入されると、お支払いの額に応じた報酬を、決済サービスの Stripe を通して<b>自動で</b>お送りします。請求書を作ったり、振り込みを待ったりする手間はありません。</p>
<h2>報酬</h2>
<table class="plan-terms"><tbody>
<tr><th>はじめの{a["intro_months"]}か月</th><td>お支払い額の<b>{a["intro"]}%</b>（紹介した方の最初のお支払いから{a["intro_months"]}か月のあいだのお支払い）</td></tr>
<tr><th>{a["intro_months"] + 1}か月目から</th><td>お支払い額の<b>{a["rate"]}%</b>。紹介した方が会員を続けるかぎり、毎月ずっと</td></tr>
<tr><th>対象</th><td>このサイトで Stripe でお支払いいただくものは、会員プラン（月額1,480円。全講座見放題）と、独自資格の受験料</td></tr>
<tr><th>対象外</th><td>法人の契約、Kindle・紙の本・note（ほかの売り場で売っているもの）</td></tr>
<tr><th>計算のもと</th><td>実際のお支払い額（税込・割引のあとの額）。返金や、カードの支払いへの異議申し立てがあったお支払いには付きません</td></tr>
</tbody></table>
<p>たとえば、あなたの紹介で会員プラン（月額1,480円）を続けている方が1人いると、はじめの{a["intro_months"]}か月は毎月{ex(1480, a["intro"])}、そのあとは毎月{ex(1480, a["rate"])}です（初回は割引のあとの額で計算します）。受験料（1,000円）なら{ex(1000, a["intro"])}です。</p>
<h2>あなたの読者・視聴者への特典</h2>
<p>あなたのリンクかコードから、初めてお申し込みいただく方は、初回のお支払いが<b>{a["discount"]}%引き</b>になります（受験料を除く）。</p>
<h2>紹介の記録のしかた</h2>
<ul>
<li><b>紹介のリンク</b><br><code>https://satellite-to-decision.com/?aff=あなたのコード</code>。どのページのアドレスの後ろに付けても使えます。リンクから来た方のブラウザに{a["days"]}日のあいだ覚えておき、そのあいだのお申し込みをあなたの紹介として記録します。</li>
<li><b>紹介のコード</b><br>動画や音声など、リンクを押してもらいにくい所では、コード（たとえば SORA）を伝えてください。申し込みの画面の「特典コード」に入れると、あなたの紹介になります。</li>
<li>だれの紹介かは、その方の最初のお支払いのときに決まり、あとから変わりません。ご自身のリンクやコードでご自身が申し込んだ分は対象外です。</li>
</ul>
<h2>報酬の受け取り</h2>
<ol>
<li>パートナーのページ（<a href="{r}my/partner/">学習ページ › 紹介パートナー</a>）から、Stripe の画面で本人確認と受け取りの銀行口座を登録します（5〜10分ほど。本人確認書類が要ります）。</li>
<li>お支払いから{a["hold"]}日たって返金などがなければ、報酬が自動であなたの Stripe の口座に送られます。登録の前に付いた報酬も、登録が済めば送られます。</li>
<li>Stripe から、登録した銀行口座へ自動で振り込まれます。送金と振り込みの記録は、パートナーのページから開ける Stripe の画面で見られます。</li>
</ol>
<p>パートナーのページでは、あなたのリンクから来た人の数（検索エンジンなどの機械のアクセスを除いた、人だけの数）、登録した人・購入した人の数、報酬の明細を見られます。だれが買ったか（お名前やメールアドレス）はお知らせしません。報酬の所得の申告は、パートナーご自身で行ってください。</p>
<h2 id="rules">守っていただくこと</h2>
<ul>
<li><b>広告であることを必ず書いてください。</b>紹介料を受け取って紹介する投稿は広告です。投稿・動画・記事の見てすぐ分かる所に「PR」「広告」「プロモーション」などを入れてください（たとえば投稿の最初に「#PR」、動画なら画面と概要欄の最初に）。2023年10月から、広告であることを隠した宣伝（ステルスマーケティング）は景品表示法で禁止されています。</li>
<li>「合格できる」「転職できる」「年収が上がる」など、結果を約束する書き方はしないでください。当社もしていません。</li>
<li>当社の講座や独自資格を、サテライトデータビジネス検定の公式・公認・監修のように読める書き方はしないでください。当社の講座は独自のものです。</li>
<li>迷惑メール、ほかの人の投稿への無差別な書き込み、当社の名前やサイトの名前での検索広告は使わないでください。</li>
<li>ご自身や家族の申し込み、複数のアカウントなど、不正な方法での報酬は認めません。</li>
</ul>
<p>決まりの全文は<a href="{r}terms/#partner">利用規約 第14条の9</a>です。守られていないときは、報酬をお送りせず、パートナーの登録を止めることがあります。</p>
<h2>申し込みのしかた（その場で始められます）</h2>
<p>宇宙・衛星データ・宇宙業界の仕事・資格の勉強などについて、SNS・ブログ・動画・ポッドキャストなどで発信している方なら、フォロワーの数は問いません。</p>
<ol>
<li><a href="{r}my/partner/">紹介パートナーのページ</a>を開き、メールアドレスでログインします（パスワードは要りません）。</li>
<li>表示の名前、好きな紹介のコード、発信している場所の URL を入れて申し込みます。<b>その場で、あなたの紹介のリンクとコードが使えるようになります。</b></li>
<li>続けて、Stripe の画面で本人確認と受け取りの銀行口座を登録します（5〜10分ほど）。登録の前に付いた報酬も、登録が済めば送られます。</li>
</ol>
<p>申し込みのあとでも、発信の内容が「守っていただくこと」に合わないときは、登録を取り消すことがあります。</p>
<p><a class="btn gold" href="{r}my/partner/">いますぐ申し込む</a>　<a class="btn line" href="{r}contact/?kind=partner">先に質問する</a></p>
</div>"""


def feedback_body(r):
    """ご意見の受け口。名前もメールも取らない。Supabase の survey 表に kind=fb で入れる"""
    return f"""<div class="prose">
<p>講座とサイトへの感想・要望・使いにくい所を、いつでも受け付けています。いただいた声は、週2回の教材の見直しと、画面の改善に使います。名前やメールアドレスは送りません（お返事が必要なときは<a href="{r}contact/">お問い合わせ</a>からどうぞ）。</p>
<p>本文や問題の誤りは、各ステップの下の「このステップについて質問する」からも送れます。LINE でも受け付けています。トークで「ご意見」と書いてから続けて送ってください（ほかの言葉で始まるものは、サットAIへの質問として答えが返ります）。<a href="https://line.me/R/oaMessage/@690hrwei/?%E3%81%94%E6%84%8F%E8%A6%8B%20" target="_blank" rel="noopener">LINE で送る（「ご意見」が入った状態で開きます）</a></p>
</div>
<section class="panel" id="fb-box" style="margin-top:18px">
<div class="field"><span>どんなご意見ですか</span><div class="seg" role="group" id="fb-kind">
<button type="button" data-k="感想" aria-pressed="true">感想</button><button type="button" data-k="要望" aria-pressed="false">要望</button><button type="button" data-k="使いにくい所" aria-pressed="false">使いにくい所</button><button type="button" data-k="その他" aria-pressed="false">その他</button></div></div>
<div class="field" style="margin-top:14px"><span>満足度（任意）</span><div class="row" style="gap:8px;flex-wrap:wrap" id="fb-score">{"".join(f'<button class="btn line" type="button" data-s="{n}">{n}{"（不満）" if n == 1 else "（満足）" if n == 5 else ""}</button>' for n in range(1, 6))}</div></div>
<div class="field" style="margin-top:14px"><span>ご意見</span><textarea id="fb-text" maxlength="480" style="width:100%;min-height:120px" placeholder="たとえば、模擬試験の解説に、どの章を読めばよいかが欲しい"></textarea></div>
<p style="margin:12px 0 0"><button class="btn gold" id="fb-send" type="button">送る</button></p>
<p id="fb-msg" role="status" style="font-size:13px;margin:10px 0 0"></p>
</section>
<script>
(function(){{
  const q = new URLSearchParams(location.search), from = (q.get("from") || document.referrer.replace(location.origin, "") || "").slice(0, 120);
  let kind = "感想", score = null;
  document.querySelectorAll("#fb-kind button").forEach(b => b.onclick = () => {{ kind = b.dataset.k; document.querySelectorAll("#fb-kind button").forEach(x => x.setAttribute("aria-pressed", x === b)); }});
  document.querySelectorAll("#fb-score button").forEach(b => b.onclick = () => {{ score = +b.dataset.s; document.querySelectorAll("#fb-score button").forEach(x => x.classList.toggle("gold", x === b)); }});
  document.getElementById("fb-send").onclick = () => {{
    const t = document.getElementById("fb-text").value.trim(), msg = document.getElementById("fb-msg");
    if (t.length < 2) {{ msg.textContent = "ご意見を書いてください。"; return; }}
    const btn = document.getElementById("fb-send"); btn.disabled = true;
    fetch("https://zwzmcagvyjtxgtvegcxn.supabase.co/rest/v1/survey", {{method: "POST",
      headers: {{apikey: "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8", "Content-Type": "application/json", Prefer: "return=minimal"}},
      body: JSON.stringify({{kind: "fb", score, comment: ("［" + kind + "］" + t).slice(0, 500), page: from || null}})}})
    .then(r => {{ if (!r.ok) throw 0; document.getElementById("fb-box").innerHTML = "<p style='margin:0'>ありがとうございます。いただいたご意見は、教材と画面の見直しに使います。</p>"; }})
    .catch(() => {{ btn.disabled = false; msg.textContent = "送れませんでした。時間をおいてもう一度お試しください。"; }});
  }};
}})();
</script>"""


def rate_body(r):
    """回答の評価（メールのリンクから開く。id と token が合うときだけ1回記録）"""
    return f"""<div class="panel" id="rt-msg" role="status">記録しています…</div>
<p style="margin-top:18px"><a href="{r}ask/">別の質問を送る</a></p>
<script>
(function(){{
  var q = new URLSearchParams(location.search), el = document.getElementById("rt-msg");
  var SB = "https://zwzmcagvyjtxgtvegcxn.supabase.co", KEY = "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8";
  var id = parseInt(q.get("id"), 10), t = q.get("t"), ok = q.get("ok") === "1";
  if (!(id > 0) || !t) {{ el.textContent = "リンクが正しくありません。"; return; }}
  // s=1 はお問い合わせ（support_tickets）への回答の評価（supabase/support.sql の rate_support）
  var sup = q.get("s") === "1";
  fetch(SB + "/rest/v1/rpc/" + (sup ? "rate_support" : "rate_answer"), {{method: "POST", headers: {{apikey: KEY, "Content-Type": "application/json"}},
    body: JSON.stringify(sup ? {{tid: id, ttoken: t, ok: ok}} : {{qid: id, qtoken: t, ok: ok}})}})
  .then(function(res){{ return res.json(); }})
  .then(function(done){{ el.textContent = done === true ? "ありがとうございます。評価を記録しました。今後の回答の改善に使います。" : "この回答の評価は、すでに記録されています。"; }})
  .catch(function(){{ el.textContent = "記録できませんでした。時間をおいてもう一度お試しください。"; }});
}})();
</script>"""

def stop_body(r):
    """営業の最初の連絡の配信停止（メールのリンクから開く。そのメールの番号だけを記録する）"""
    return f"""<div class="panel" id="st-msg" role="status">手続きしています…</div>
<p style="margin-top:18px">ご連絡をお送りしたことをお詫びします。ご不明な点は<a href="{r}contact/">お問い合わせ</a>からお知らせください。</p>
<script>
(function(){{
  var qs = new URLSearchParams(location.search), m = qs.get("m") || "", t = qs.get("t") || "", el = document.getElementById("st-msg");
  var SB = "https://zwzmcagvyjtxgtvegcxn.supabase.co", KEY = "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8";
  if (/^[0-9a-f-]{{36}}$/.test(m)) {{
    fetch(SB + "/rest/v1/rpc/mail_stop", {{method: "POST", headers: {{apikey: KEY, "Content-Type": "application/json"}}, body: JSON.stringify({{t: m}})}})
    .then(function(res){{ if (!res.ok) throw new Error(res.status); el.textContent = "承りました。ご案内のメールは、今後お送りしません（ログインのメールとお支払いの知らせは届きます）。学習ページの「記録と設定」から、いつでも受け取る設定に戻せます。"; }})
    .catch(function(){{ el.textContent = "手続きできませんでした。お手数ですが、届いたメールにそのまま「停止」とご返信ください。"; }});
    return;
  }}
  if (!/^[0-9a-f-]{{36}}$/.test(t)) {{ el.textContent = "リンクが正しくありません。お手数ですが、届いたメールにそのまま「停止」とご返信ください。"; return; }}
  fetch(SB + "/rest/v1/rpc/sales_stop", {{method: "POST", headers: {{apikey: KEY, "Content-Type": "application/json"}}, body: JSON.stringify({{t: t}})}})
  .then(function(res){{ if (!res.ok) throw new Error(res.status); el.textContent = "承りました。今後、このアドレスへのご案内はお送りしません。"; }})
  .catch(function(){{ el.textContent = "手続きできませんでした。お手数ですが、届いたメールにそのまま「停止」とご返信ください。"; }});
}})();
</script>"""


# お問い合わせの種類（supabase/support.sql の kind）。並びは画面の選択肢の順。
# 解約・支払い・ログイン・苦情・情報の削除・法人などは、非公開のリポジトリの ops/support/ が佐藤さん確認の下書きにする（自動では返さない）
CONTACT_KINDS = [
    ("howto", "講座・サイトの使い方"), ("content", "講座の内容についての質問"), ("error", "講座の内容の誤りのご指摘"),
    ("login", "ログインできない・メールが届かない"), ("cancel", "解約・プランの変更"), ("billing", "お支払い・請求・返金"),
    ("paperwork", "見積書・請求書・領収書のご依頼"), ("complaint", "ご不満・苦情"), ("privacy", "登録情報の削除・開示"),
    ("business", "会社や部署での利用、研修"), ("cert", "独自資格の講座・受験"), ("media", "取材、講演、掲載"), ("partner", "紹介パートナーへの応募"), ("other", "その他"),
]


def contact_form(r):
    opts = "".join(f'<option value="{k}" data-k="{k}"{" selected" if k == "other" else ""}>{t}</option>' for k, t in CONTACT_KINDS)
    return f"""<p>下のフォームからお送りください。受け付けると、すぐに確認のメールが届きます。講座の使い方などは通常1営業日以内、契約やお支払いに関わることは運営者が確かめて2営業日以内にお返事します。</p>
<form class="form" id="cf" novalidate>
  <div class="f" data-need="1"><label for="c-name">お名前<span class="req">必須</span></label><input type="text" id="c-name" autocomplete="name" maxlength="100"><p class="err">お名前を入れてください。</p></div>
  <div class="f"><label for="c-org">会社名・団体名<span class="opt">任意</span></label><input type="text" id="c-org" autocomplete="organization" maxlength="150"></div>
  <div class="f" data-need="email"><label for="c-email">メールアドレス<span class="req">必須</span></label><input type="email" id="c-email" autocomplete="email" maxlength="200"><p class="help">お返事はこのアドレスに送ります。会員の方は、ログインに使っているアドレスだと、ご契約を早く確かめられます。</p><p class="err">メールアドレスの形を確かめてください（たとえば name@example.com）。</p></div>
  <div class="f"><label for="c-kind">お問い合わせの種類</label><select id="c-kind">{opts}</select>
    <div class="soon-note" id="c-self" style="display:none;margin-top:10px"></div></div>
  <div class="f" data-need="1"><label for="c-body">お問い合わせの内容<span class="req">必須</span></label><textarea id="c-body" maxlength="4000"></textarea><p class="help">講座の誤りのご指摘は、章とステップの番号を添えていただけると助かります。カードの番号は書かないでください。</p><p class="err">内容を入れてください（5文字以上）。</p></div>
  <div class="hp" aria-hidden="true"><label for="c-web">この欄は空のままにしてください</label><input type="text" id="c-web" tabindex="-1" autocomplete="off"></div>
  <div class="f agree" data-need="agree"><input type="checkbox" id="c-agree"><label for="c-agree"><a href="{r}privacy/" target="_blank">プライバシーポリシー</a>に同意して送信します<span class="req">必須</span></label><p class="err" style="flex-basis:100%">同意のチェックを入れてください。</p></div>
  <button class="btn" type="submit" id="c-send">送信する</button>
  <p class="err" id="c-fail" role="alert" style="margin-top:10px">送信できませんでした。通信の状態を確かめて、もう一度お試しください。うまくいかない場合は<a href="{FORM}/viewform" target="_blank" rel="noopener">こちらのフォーム</a>か、customer.hub@satellite-to-decision.com へお送りください。</p>
</form>
<div class="done-box" id="c-done" role="status" tabindex="-1"><h2 style="margin-top:0;font-size:19px">送信しました</h2><p>お問い合わせありがとうございます。確認のメールをお送りしました。内容を確かめて、ご入力のメールアドレスにお返事します。届かないときは、迷惑メールのフォルダもご確認ください。</p><p style="margin-bottom:0"><a href="{r}">トップページに戻る</a></p></div>
<noscript><p>このフォームは JavaScript を使います。使えない場合は<a href="{FORM}/viewform">こちらのフォーム</a>からお送りください。</p></noscript>
<script>
(function(){{
  // 送り先は Supabase の support_tickets（supabase/support.sql。書き込むだけで読めない）。
  // 送れなかったときだけ、前からの Google フォームに送る（届いたものは持ち主のアドレスに通知される）
  var SB = "https://zwzmcagvyjtxgtvegcxn.supabase.co", KEY = "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8";
  var POST = "{FORM}/formResponse";
  var F = {{name:"entry.2005620554", email:"entry.1045781291", tel:"entry.1166974658", body:"entry.839337160"}};
  var form = document.getElementById("cf"), $ = function(id){{ return document.getElementById(id); }};
  // 種類ごとの「すぐにご自分でできること」（待たずに済むものは先に案内する）
  var SELF = {{
    login: 'お急ぎなら、<a href="{r}login/">ログインの画面</a>で、メールのリンクのかわりに<b>6桁の番号</b>でも入れます。メールが届かないときは、迷惑メールのフォルダと、customer.hub@satellite-to-decision.com からのメールが受け取れる設定かをご確認ください。',
    cancel: '解約は、ログインして<a href="{r}my/plan/">会員プラン</a>の「契約の確認・解約」から、いつでもご自分でできます。解約しても、お支払い済みの期間の終わりまで使えます。手続きがうまくいかないときは、このままお送りください。',
    billing: 'カードの変更と、お支払いの記録（領収書）は、<a href="{r}my/plan/">会員プラン</a>の「契約の確認・解約」から開く画面で確かめられます。返金の決まりは<a href="{r}legal/">特定商取引法に基づく表示</a>のとおりです。二重の決済などは、このままお送りください。',
    paperwork: 'お申し込みのメールアドレス、買ったもの（たとえば会員プランの月額）、宛名、必要な書類（見積書・請求書・領収書）を書いてください。',
    privacy: '学習の記録は<a href="{r}my/settings/">記録と設定</a>からご自分で消せます。メールアドレスを含めて会員の情報をすべて消したいときは、このままお送りください。'
  }};
  function hint(){{ var k = $("c-kind").value, box = $("c-self"); box.innerHTML = SELF[k] || ""; box.style.display = SELF[k] ? "block" : "none";
    $("c-body").placeholder = k === "paperwork" ? "お申し込みのメールアドレス、買ったもの、宛名、必要な書類を書いてください" : ""; }}
  var k0 = (new URLSearchParams(location.search).get("kind") || "").replace(/[^a-z]/g, ""), o0 = k0 && form.querySelector('#c-kind option[data-k="' + k0 + '"]');
  if (o0) o0.selected = true;
  $("c-kind").addEventListener("change", hint); hint();
  function check(){{ var good = true; form.querySelectorAll(".f[data-need]").forEach(function(box){{ var need = box.getAttribute("data-need"), el = box.querySelector("input,textarea");
    var v = el.type === "checkbox" ? el.checked : el.value.trim(); var ok = need === "email" ? /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(v) : need === "1" && el.tagName === "TEXTAREA" ? v.length >= 5 : !!v;
    box.classList.toggle("bad", !ok); if (!ok && good) {{ el.focus(); good = false; }} }}); return good; }}
  function viaGoogle(){{
    var org = $("c-org").value.trim(), kt = $("c-kind").options[$("c-kind").selectedIndex].text;
    var body = "【種類】" + kt + "\\n" + (org ? "【会社・団体】" + org + "\\n" : "") + "【送信元】" + location.href + "\\n\\n" + $("c-body").value.trim();
    var d = new URLSearchParams(); d.append(F.name, $("c-name").value.trim()); d.append(F.email, $("c-email").value.trim()); d.append(F.tel, ""); d.append(F.body, body);
    return fetch(POST, {{method:"POST", mode:"no-cors", body:d}});
  }}
  function done(){{ form.style.display = "none"; var x = $("c-done"); x.style.display = "block"; x.focus(); }}
  form.addEventListener("submit", function(ev){{ ev.preventDefault(); $("c-fail").style.display = "none"; if ($("c-web").value) return; if (!check()) return;
    var b = $("c-send"); b.disabled = true; b.textContent = "送信しています…";
    var row = {{email: $("c-email").value.trim(), name: $("c-name").value.trim(), org: $("c-org").value.trim() || null, kind: $("c-kind").value,
      body: $("c-body").value.trim(), page: (document.referrer || location.href).slice(0, 300)}};
    fetch(SB + "/rest/v1/support_tickets", {{method: "POST", headers: {{apikey: KEY, "Content-Type": "application/json", Prefer: "return=minimal"}}, body: JSON.stringify(row)}})
      .then(function(res){{ if (!res.ok) throw new Error(res.status); done(); }})
      .catch(function(){{ viaGoogle().then(done).catch(function(){{ $("c-fail").style.display = "block"; b.disabled = false; b.textContent = "送信する"; }}); }}); }});
  form.querySelectorAll("input,textarea").forEach(function(el){{ el.addEventListener("input", function(){{ var x = el.closest(".f"); if (x) x.classList.remove("bad"); }}); }});
}})();
</script>"""


# ---------------------------------------------------------------- 学習側のページ（中身は assets/my.js が描く）
def build_member():
    member_page("my/index.html", "top", "マイページ", """<div class="m-cols"><div>
<section class="panel" id="d-notice"></section>
<section id="d-resume"></section>
<section class="panel" id="d-fields" hidden></section>
<section class="panel" id="d-week"></section>
<section class="panel" id="d-chal"></section>
</div><div>
<section class="panel"><h2>学習ツール</h2><div class="tiles" id="d-tools"></div></section>
<section class="panel" id="d-exam"></section>
<section class="panel" id="d-articles"></section>
</div></div>
<script>/* 分野の講座（scripts/fields.py）。学んだことがある講座への入口を assets/my.js の fieldPanel が出す */
window.FIELD_COURSES = """ + json.dumps([{"id": c["id"], "title": c["title"], "field": FIELD_NAME.get(c["field"], ""), "chapters": [{"id": x["id"], "no": x["no"], "title": x["title"]} for x in c["chapters"]]} for c in _FIELD_COURSES.values()], ensure_ascii=False).replace("</", "<\\/") + """;</script>""", tabs=True)
    member_page("my/flow/index.html", "flow", "学習フロー", """<section class="panel" id="f-plan"></section>
<section class="panel"><div class="panel-h"><span>学習フロー</span><span style="font-size:12.5px;color:var(--muted);font-weight:400">上から順に進めると、講座全体を一周できます</span></div><div id="f-list"></div></section>""", tabs=True)
    member_page("my/course/index.html", "course", "コース", '<div id="c-body"></div>', tabs=True)
    member_page("my/summary/index.html", "summary", "学習レポート", '<div id="s-body"></div>')
    member_page("my/review/index.html", "review", "問題復習", '<div id="r-body"></div>')
    member_page("my/search/index.html", "search", "用語検索", '<section class="panel"><h2>用語検索</h2><div id="q-body"></div></section>')
    member_page("my/note/index.html", "note", "マイノート", '<div id="n-body"></div>')
    member_page("my/sticky/index.html", "sticky", "メモ", '<div id="k-body"></div>')
    member_page("my/challenge/index.html", "challenge", "チャレンジ", '<div id="h-body"></div>')
    member_page("my/notice/index.html", "notice", "お知らせ", '<section class="panel"><h2>お知らせ</h2><div id="o-body"></div></section>')
    member_page("my/settings/index.html", "settings", "記録と設定", '<div id="g-body"></div>')
    write("assets/plan-volume.js", "// 自動で作る。手で直さない（scripts/build.py の plan_volume）\nwindow.PLAN_VOLUME = " + json.dumps(plan_volume(), ensure_ascii=False) + ";\n")
    member_page("my/plan/index.html", "plan", "会員プラン", '<div id="g-body"></div>', scripts=("assets/plan-volume.js",))
    # 有料顧問チャット（supabase/advisor.sql、assets/advisor.js。下書きは非公開のリポジトリの ops/advisor/）
    member_page("my/advisor/index.html", "advisor", "有料顧問チャット", '<div id="adv-body"></div>', scripts=("assets/advisor.js",))
    member_page("my/org/index.html", "org", "法人の受講者", '<div id="g-body"></div>')
    member_page("my/partner/index.html", "partner", "紹介パートナー", '<div id="pt-body"></div>', scripts=("assets/partner.js",))
    certs.build_member(sys.modules[__name__])
    reports.build(sys.modules[__name__])
    member_page("my/guide/index.html", "guide", "操作ガイド", f"""<section class="panel guide">
<h2>この学習ページでできること</h2>
<p>{COURSE_NAME}を、決まった順に進めたり、問題だけ解いたり、間違えた問題を出し直したりできます。第1〜2章はログインしなくても使えます。記録はこのブラウザの中に残り、ログインすると、ほかの端末でも続きから学べます。</p>
<h2>学習フロー　順に進める</h2>
<p>10問力試し → 第1章〜第11章 → 模擬試験2回 の順に並んでいます。次にやるところに印が付きます。受験日を入れると、残りの日数と、1日あたりに進めるステップ数の目安が出ます。</p>
<h2>コース　読むだけ・解くだけを選ぶ</h2>
<p>「テキスト」は本文を読む章の一覧、「問題集」は章末テストだけを解く一覧、「模擬試験」は本番形式の2回分です。</p>
<h2>学習画面の使い方</h2>
<ul><li>上の帯の細い線が、章のステップです。押すとそのステップに移ります。</li><li>「目次」で、章のステップの一覧が開きます。</li><li>選択肢は 1〜4（または A〜D）のキーでも選べます。→ キーで次へ、← キーで前へ進みます。</li><li>章末テストは1問ごとに正誤と解説が出て、「次の問題 →」で進みます。間違えた問題は「間違えた問題だけ」で解き直せます。</li></ul>
<h2>問題復習　間違えた問題を出し直す</h2>
<p>理解チェックと章末テストで間違えた問題を集めて、出し直します。「間違えたまま」「一度でも間違えた」「まだ解いていない」「すべて」から選び、章と問題数を決めて始めます。気になる問題には「あとで見直す」の印を付けられます。</p>
<h2>学習レポート</h2>
<p>連続日数、終えたステップの数、解いた問題の数、章ごとの進み具合と章末テストの結果、模擬試験の結果を見られます。学習時間は測っていないため、終えたステップの「読む目安」の合計を学習量の目安として出しています。</p>
<h2>用語検索・マイノート・メモ</h2>
<p>用語検索は、用語集と本文のステップの見出しから探します。マイノートは章ごとにまとめる長めの書き込み、メモは付せんのような短い書き込みです。</p>
<h2>チャレンジ</h2>
<p>「3日続けて学ぶ」「章末テストで7割」などの小さな目標です。達成すると印が付きます。</p>
<h2>記録を別の端末に移す・消す</h2>
<p>「記録と設定」で、学習の記録をファイルに書き出し、別の端末で読み込めます。記録を消すこともできます。</p>
</section>""")


def build_learn():
    """学習画面（講座の本体）。貼り付けられた集中デザイン版の画面の作りをそのまま使う。"""
    path = "learn/index.html"
    r = rel(path)
    write(path, f"""<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{COURSE_NAME}｜{SITE_NAME}</title>
<meta name="description" content="サテライトデータビジネス検定の対策講座。1ステップずつ読んで、解いて、確かめる学習画面。">
<link rel="icon" href="{r}assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="app.css">
</head>
<body data-root="{r}">
<header class="bar">
  <div class="bar-in">
    <button class="tocbtn" id="tocbtn" type="button" aria-controls="nav" aria-expanded="false" hidden><span class="burger" aria-hidden="true"></span>目次</button>
    <div class="crumb" id="crumb"></div>
    <div class="streak" id="streak" aria-label="連続学習日数"></div>
    <a class="acct" href="{r}login/" data-acct>ログイン</a>
  </div>
  <div class="prog" id="prog" aria-label="進み具合" hidden>
    <ol class="segs" id="segs"></ol>
    <div class="pmeta"><span class="pct" id="pct">0%</span><span id="left"></span></div>
    <div class="fill" id="fill" hidden></div>
  </div>
</header>
<div class="scrim" id="scrim" hidden></div>
<div class="wrap">
  <nav class="steps" id="nav" aria-label="ステップ"></nav>
  <main><div class="card" id="view"></div></main>
</div>
<footer class="foot" id="foot"></footer>
<script src="{r}assets/store.js"></script>
<script src="{r}assets/sync.js"></script>
<script src="{r}course/course.js"></script>
<script src="{r}course/glossary.js"></script>
<script src="focus.js"></script>
<script src="{r}course/figdata.js"></script>
<script src="videos.js"></script>
<script src="engine.js"></script>
<script src="readings.js"></script>
<script src="drill.js"></script>
</body>
</html>
""")


# ---------------------------------------------------------------- ブランドのトップと、その周りのページ
STANCE_ICONS = [
    '<svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true" fill="none" stroke="#12314f" stroke-width="1.6"><circle cx="28" cy="28" r="26"/><path d="M8 28h40M28 8v40"/><circle cx="28" cy="28" r="4" fill="#e0a21b" stroke="none"/></svg>',
    '<svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true" fill="none" stroke="#12314f" stroke-width="1.6"><rect x="8" y="6" width="34" height="44" rx="3"/><path d="M15 18h20M15 26h20M15 34h12"/><circle cx="44" cy="44" r="7" fill="#e0a21b" stroke="none"/></svg>',
    '<svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true" fill="none" stroke="#12314f" stroke-width="1.6"><path d="M6 46 L22 30 L32 38 L50 14"/><circle cx="50" cy="14" r="5" fill="#e0a21b" stroke="none"/><path d="M6 50h44"/></svg>',
]
EARTH = ('<svg class="earth" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">'
         '<circle cx="720" cy="2180" r="1560" fill="#f3f6f9"/><circle cx="720" cy="2180" r="1560" fill="none" stroke="#59a5e0" stroke-width="2" stroke-opacity=".55"/>'
         '<circle cx="720" cy="2180" r="1590" fill="none" stroke="#59a5e0" stroke-width="1" stroke-opacity=".25"/>'
         '<ellipse cx="720" cy="700" rx="760" ry="150" fill="none" stroke="#12314f" stroke-opacity=".12" stroke-dasharray="2 8" transform="rotate(-6 720 700)"/>'
         '<circle cx="1352" cy="612" r="6" fill="#e0a21b"/></svg>')


# トップの最初の画面の衛星（2026-12-16 佐藤さんの依頼「右側に衛星っぽい何かを、測位衛星、地球観測衛星とかの多種類を」
# → 平面の絵は「酷すぎる。写実的なやつがいい」「スマホ版とPC版の両方」）。画像は assets/sats/*.webp。
# NASA の公開の3Dモデル（Landsat 8、GOES-R、TDRS、SMAP。NASA の著作物でパブリックドメイン）を、背景を透明にして描き出したもの。
# 測位衛星は NASA に公開モデルが無いので、当社が3Dで作った一般的な形（特定の衛星の再現ではない）。
# PC は見出しの右側に散らして置き、せまい画面とスマホは見出しの下に横1列（横に送れる）で出す。
SAT_ITEMS = [  # (ファイル, 札, PC の位置 left%, top%, 幅%)。並びはスマホの横1列の順（地球観測をいちばん左。2026-12-16 佐藤さん）。PC は左右に互い違いに置き、重ならないようにする
    ("landsat", "地球観測衛星（光学）", 0, 22, 46),
    ("smap", "地球観測衛星（SAR）", 62, 72, 22),
    ("tdrs", "通信衛星", 52, 0, 40),
    ("gps", "測位衛星", 4, 60, 44),
    ("goes", "気象衛星", 58, 38, 34),
]
SATS = ('<ul class="b-sats" aria-label="衛星の種類">' + "".join(
    f'<li style="--x:{x}%;--y:{y}%;--w:{w}%;--d:{i * .9:.1f}s"><img src="assets/sats/{f}.webp" alt="" loading="eager" decoding="async"><span>{lb}</span></li>'
    for i, (f, lb, x, y, w) in enumerate(SAT_ITEMS)) + '</ul>')


# お知らせの分類（news/ のタブ）。data/notices.json の cat、記事は kind（news・cases）から決める
NEWS_CATS = [("site", "講座・サイトの更新"), ("cases", "活用事例"), ("news", "業界ニュース")]
NEWS_CAT_NAME = dict(NEWS_CATS)
NEWS_PER_KIND = 10
NEWS_EXTRA = []  # news/ にだけ出す記事（main() が入れる）
FIELD_ARTS = {}  # 分野 → 記事（ニュース・活用事例。新しい順）。main() が入れ、scripts/fields.py が講座の紹介に出す


# 記事の分野（ニュースの絞り込み。上のメニューの「ニュース」の中）。言葉で振り分け、1つの記事が複数の分野に入ってよい
FIELD_WORDS = {"gnss": r"GNSS|測位|みちびき|QZSS|準天頂|MADOCA",
               "com": r"衛星通信|通信衛星|Starlink|スターリンク|衛星ブロードバンド|衛星直接通信|衛星インターネット",
               "wx": r"気象衛星|ひまわり|気象予報|天気予報|気象データ|雨量|天候|降水",
               "pol": r"内閣府|宇宙基本計画|宇宙戦略基金|宇宙活動法|政策|国土交通省|国交省|農水省|農林水産省|総務省|経済産業省|経産省|文部科学省|閣議|予算"}


def fields_of(text):
    fs = [k for k, p in FIELD_WORDS.items() if re.search(p, text)]
    if re.search(r"衛星データ|衛星画像|SAR|光学|観測|干渉", text) or not ({"gnss", "com", "wx"} & set(fs)):
        fs.insert(0, "eo")
    return fs


def news_cat(x):
    return x.get("cat") or {"cases": "cases", "news": "news"}.get(x.get("akind", ""), "site")


def news_items(notices, n=None, tagged=False):
    items = notices[:n] if n else notices
    out = []
    for x in items:
        c = news_cat(x)
        tag = f'<span class="b-newscat c-{c}">{NEWS_CAT_NAME[c]}</span>' if tagged else ""
        fd = (f' data-f="{" ".join(x["fields"])}"' if x.get("fields") else "") + (' data-more="1" hidden' if x.get("more") else "")
        out.append(f'<li data-cat="{c}"{fd}><time>{esc(x["date"].replace("-", "."))}</time>{tag}<a href="{{r}}{esc(x["url"])}">{esc(x["title"])}</a></li>')
    return "".join(out)


def news_tabs(items):
    """ニュースのタブ。上は分類（?cat=）、下は分野（?f=。観測・測位・通信・気象・政策）。JS が無くても、全部が並ぶ。"""
    base = [x for x in items if not x.get("more")]
    counts = {c: sum(1 for x in base if news_cat(x) == c) for c, _ in NEWS_CATS}
    tabs = [("all", "すべて", len(base))] + [(c, t, counts[c]) for c, t in NEWS_CATS if counts[c]]
    btns = "".join(f'<a role="tab" href="?cat={c}" data-cat="{c}" aria-selected="{"true" if c == "all" else "false"}">{t}<small>{k}</small></a>' for c, t, k in tabs)
    fk = [k for k, _ in FIELDS] + ["pol"]
    fc = {k: sum(1 for x in items if k in (x.get("fields") or [])) for k in fk}
    fb = '<a href="?" data-f="" aria-pressed="true">すべての分野</a>' + "".join(
        f'<a href="?f={k}" data-f="{k}" class="f-{k}" aria-pressed="false">{FIELD_NAME[k]}<small>{fc[k]}</small></a>' for k in fk)
    js = """<script>(function(){var nav=document.querySelector('.b-newstabs'),fn=document.querySelector('.b-newsfields'),list=document.querySelector('.b-newslist'),em=document.querySelector('.b-newsempty');if(!nav||!list)return;
var st={cat:'all',f:''};
function draw(push){var n=0;nav.querySelectorAll('[role=tab]').forEach(function(a){a.setAttribute('aria-selected',a.dataset.cat===st.cat?'true':'false')});
if(fn)fn.querySelectorAll('a').forEach(function(a){a.setAttribute('aria-pressed',a.dataset.f===st.f?'true':'false')});
list.querySelectorAll('li').forEach(function(li){var h=(st.cat!=='all'&&li.dataset.cat!==st.cat)||(!st.f&&li.dataset.more)||(st.f&&(' '+(li.dataset.f||'')+' ').indexOf(' '+st.f+' ')<0);li.hidden=h;if(!h)n++});
if(em)em.hidden=n>0;
if(push){var u=new URL(location.href);if(st.cat==='all')u.searchParams.delete('cat');else u.searchParams.set('cat',st.cat);if(st.f)u.searchParams.set('f',st.f);else u.searchParams.delete('f');history.replaceState(null,'',u)}}
nav.addEventListener('click',function(e){var a=e.target.closest('[role=tab]');if(!a)return;e.preventDefault();st.cat=a.dataset.cat;draw(true)});
if(fn)fn.addEventListener('click',function(e){var a=e.target.closest('a');if(!a)return;e.preventDefault();st.f=a.dataset.f;draw(true)});
var q=new URLSearchParams(location.search);st.cat=nav.querySelector('[data-cat="'+q.get('cat')+'"]')?q.get('cat'):'all';st.f=fn&&fn.querySelector('[data-f="'+q.get('f')+'"]')?q.get('f'):'';draw(false)})();</script>"""
    return (f'<nav class="b-newstabs" role="tablist" aria-label="ニュースの分類">{btns}</nav>'
            f'<nav class="b-newsfields" aria-label="分野">{fb}</nav>'), js


# トップの「サットAI」の大枠（「私たちが、していること」とお知らせの間。2026-12-16 佐藤さんの依頼、案B 会話の見本つき）。
# 右の会話は見本（動かない）。答えの中身は用語集の「SARセンサ」「光学センサ」（第4章）と同じことだけを書く。
def ask_ai_section():
    feats = [("出典つき", "答えの根拠になった講座の章や記事を、番号で示します"),
             ("次に読む章へ", "勧める章や記事には、そのままリンクします"),
             ("相談の種類を選べる", "学習コーチ、衛星・データ選び、キャリア相談など")]
    return f"""<section class="b-sec b-ask"><div class="in">
  <div class="b-ask-l"><p class="b-eyebrow">ASK SAT AI</p><h2>聞ける人がいなくても、<br>サットAIに聞ける</h2>
  <p class="b-ask-lead">衛星データのことを社内で聞ける人がいないときも、ひとりで学んでいるときも。サットAIが、講座と記事をもとにその場で答えます。</p>
  <ul class="b-ask-feat">{''.join(f'<li><b>{h}</b>{d}</li>' for h, d in feats)}</ul>
  <a class="btn gold big" href="ai/">サットAIに聞いてみる →</a>
  <p class="b-ask-note">無料の登録で3回まで、会員は1日60回まで。</p></div>
  <div class="b-ask-chat" aria-hidden="true">
    <p class="b-ask-tag">サットAIの答えの例</p>
    <p class="b-ask-q">SAR と光学衛星は、どう使い分けますか</p>
    <div class="b-ask-a"><p>雲が多い日や夜も地表の変化を見たいなら、SAR が向いています。自分で出した電波の跳ね返りを見るので、天気と時間に左右されにくいからです<sup>1</sup>。</p>
    <p>色や形を見て判断したいなら、光学衛星です。ただし雲と夜には弱いので、撮れない日がある前提で計画します<sup>2</sup>。</p>
    <p class="b-ask-src"><span>1</span>第4章　SARセンサ<span>2</span>第4章　光学センサ</p></div>
  </div>
</div></section>"""


def build_brand(notices):
    """トップページ（ブランドのページ）。売り込みのボタンは置かず、考え方と入口だけを見せる。
    見出しと最初の導線は、発信の2つの読者（①検定を受けようとしている社会人、②宇宙業界への転職を考えている人。
    PERSONA と spacify-jp/eisei-kouza の patterns/persona.md）に向ける。法人・自治体・海外向けはメニューとフッターだけに置く。"""
    r = "./"
    nav = nav_links(r)
    stance = [("中立であること", "特定の衛星会社や解析会社を勧めません。事業者から掲載料や紹介料も受け取りません。選ぶのは、いつも使う人です。"),
              ("根拠を示すこと", "数字と事例には、すべて出典を付けます。自分たちで分析した結果は、どうやって出したかも一緒に公開します。"),
              ("ひとりで学べるようにすること", "答えを代わりに出すのではなく、社内に聞ける人がいなくても、転職してひとりでも、自分で判断できる基礎を身につけ、学んだことを示せるようにすることを目指します。")]
    does = [("courses/sdb/", "学ぶ", "サテライトデータビジネス検定の対策講座（全11章・模擬試験2回）。1ステップ約5分で、通勤や昼休みにも進められます。第1〜2章は無料。", "講座を見る"),
            (LINE_URL, "続ける", "ひとりでも続くように、LINE で火曜と金曜の朝に新しい記事を1本（無料）。火曜は衛星データのことを社内で聞ける人がいない方へ、金曜は会社の研修がなくひとりで学ぶ方へ、ニュースと活用事例を届けます。分からないことは、LINE のトークでサットAIに質問できます。", "LINE で受け取る・質問する"),
            ("exam/", "示す", "学んだことを、名刺や履歴書に書ける形に。サテライトデータビジネス検定の勉強法と過去問についての説明と、当社の独自資格（合格者は「SD認定」と書けます）。", "試験情報と勉強法"),
            ("articles/", "市場を読む", "検定の範囲の話が、ニュースや活用事例ではどう使われているか。公開資料をもとに、出典つきで整理しています。", "読みものを見る")]
    write("index.html", head("", "衛星を軸に。社内で聞ける人がいない新しい分野でも（衛星データ 入門・独学）、宇宙業界への転職で自分で学ぶときも、できることを示す物差し（サテライトデータビジネス検定の勉強法・対策）がほしいときも。月額1,480円で全講座見放題、第1〜2章と10問力試しは無料。", r, intl.alternates()) + f"""<body class="brand">
<header class="b-head"><div class="in">
  <a class="b-logo" href="./">{LOGO}<span>{SITE_NAME}</span></a>
  <button class="menu-btn" type="button" aria-expanded="false" onclick="document.body.classList.toggle('menu-open');this.setAttribute('aria-expanded',document.body.classList.contains('menu-open'))">{ico('menu')}メニュー</button>
  <nav class="b-nav" aria-label="サイトの案内">{nav}</nav>
</div></header>
<main>
<section class="b-hero">{EARTH}<div class="in">
  <p class="b-eyebrow">SATELLITE TO DECISION　衛星データの講座・AI・相談</p>
  <h1>衛星を軸に。</h1>
  {SATS}
  <p class="b-what">{HERO_WHAT}</p>
  {hero_doors(r)}
  {plan_banner(r, hero=True)}
  <p class="b-hero-cta"><a class="btn gold big" href="my/plan/">月額1,480円で始める</a><a class="btn line big" href="learn/#quiz">まず10問力試し（無料）</a></p>
  {team_band(r)}
</div></section>
{agencies.band(r)}
<section class="b-sec" id="for"><div class="in">
  <p class="b-eyebrow">FOUR SCENES</p><h2>4つの場面の、学ぶ場所です</h2>
  <div class="b-for four">{''.join(f'<div><p class="b-scene">場面{i + 1}　{sc}</p><h3>{head}</h3><p>{d}</p><ul>{"".join(f'<li><a href="{u}">{t} →</a></li>' for u, t in links)}</ul></div>' for i, (sc, head, d, links) in enumerate(SCENES))}</div>
</div></section>
<section class="b-sec" id="stance" style="padding-top:0"><div class="in">
  <p class="b-eyebrow">OUR STANCE</p><h2>私たちが、大切にしていること</h2>
  <div class="b-stance">{''.join(f'<div>{STANCE_ICONS[i]}<h3>{h}</h3><p>{d}</p></div>' for i, (h, d) in enumerate(stance))}</div>
</div></section>
<section class="b-do"><div class="in">
  <p class="b-eyebrow">WHAT WE DO</p><h2>私たちが、していること</h2>
  <div class="b-rows">{''.join(f'<a href="{u}"{' target="_blank" rel="noopener"' if u.startswith('http') else ''}><b>{h}</b><span>{d}</span><em>{l} →</em></a>' for u, h, d, l in does)}</div>
</div></section>
{ask_ai_section()}
<section class="b-sec b-news"><div class="in">
  <div><p class="b-eyebrow">NEWS</p><h2>お知らせ</h2><a href="news/">すべて見る →</a></div>
  <ul>{news_items(notices, 4).replace('{r}', r)}</ul>
</div></section>
<section class="b-sec" style="padding-top:0"><div class="in"><div class="b-company">
  <div><p class="b-eyebrow">COMPANY</p><p>{SITE_NAME} は、{f'本社を{esc(team_data()["hq"])}に置き、日本では' if (team_data() or {}).get("hq") else ''}Spacify合同会社が運営しています。</p>{regions_html(team_data() or {}, "b-regions")}</div>
  <nav aria-label="運営について"><a href="about/#company">会社概要 →</a><a href="about/#policy">中立性の方針 →</a><a href="contact/">お問い合わせ →</a></nav>
</div></div></section>
</main>
<footer class="b-foot"><div class="in">
  <a href="exam/">試験情報と勉強法</a><a href="career/">宇宙業界で働きたい方へ</a><a href="business/">法人の方へ</a><a href="legal/">特定商取引法に基づく表示</a><a href="privacy/">プライバシーポリシー</a><a href="terms/">利用規約</a><a href="feedback/">ご意見を送る</a><a href="https://note.com/s_to_decision" target="_blank" rel="noopener">note</a><span>© Spacify合同会社</span>
</div></footer>
</body></html>
""")


def build_brand_pages(notices):
    # お知らせ
    path = "news/index.html"; r = rel(path)
    items = sorted(notices + NEWS_EXTRA, key=lambda x: x["date"], reverse=True)
    tabs, js = news_tabs(items)
    body = pagehead("ニュース", "衛星の業界ニュースと活用事例の記事、講座・サイトの更新のお知らせです。分野（観測・測位・通信・気象・政策）でも絞り込めます。", ((r, "トップ"),), "News") + \
        f'<div class="narrow" style="padding-top:30px;padding-bottom:60px">{tabs}<ul class="b-newslist">{news_items(items, tagged=True).replace("{r}", r)}</ul>' \
        f'<p class="b-newsempty" hidden>この分野の記事は、まだありません。これから足していきます。</p></div>{js}'
    pub_page(path, "ニュース　衛星の観測・測位・通信・気象と政策", "衛星の業界ニュースと活用事例の解説、講座・サイトの更新のお知らせ。観測・測位・通信・気象・政策の分野で絞り込めます。", body, "news/")

    # 法人の方へ（料金表は data/business-prices.json。見積り依頼は Supabase の quote_requests に入り、非公開のリポジトリの定期処理が見積書を返す）
    path = "business/index.html"; r = rel(path)
    body = business_hero(r) + business_body(r)
    pub_page(path, "法人の方へ　衛星データの社内教育と、できる人を見分ける物差し", "社内に衛星データを教えられる先輩がいない部署に。チームライセンス、勉強会パッケージ、法人研修、改変できる説明用スライド、提案書・仕様書の添削、顧問契約、ベンダー選定支援、PoC設計レビュー。見積書・請求書・領収書に対応。", body, "business/", extra_head=f'<link rel="stylesheet" href="{r}assets/rfp.css">\n<link rel="stylesheet" href="{r}assets/business.css">\n')

    # 無料の質問（AI が答える。受け口は Supabase の questions、回答は非公開のリポジトリの定期処理）
    path = "ask/index.html"; r = rel(path)
    body = pagehead("AI に質問する", "講座と検定の勉強についての質問に、AI が根拠を付けて無料でお答えします。", ((r, "トップ"),), "Ask") + \
        f'<div class="narrow" style="padding-top:30px;padding-bottom:60px">{ask_body(r)}</div>'
    pub_page(path, "AI に質問する", "講座と検定の勉強についての質問に、AI が根拠を付けて無料でお答えします。", body, "ask/")
    build_ai()
    agencies.build(sys.modules[__name__])   # 宇宙機関の新しい動き（agencies/）
    # ご意見の受け口（サイトの各所の「ご意見を送る」がここに来る。survey 表に kind=fb で入る）
    path = "feedback/index.html"; r = rel(path)
    body = pagehead("ご意見を送る", "講座とサイトへの感想・要望・使いにくい所を、いつでも受け付けています。", ((r, "トップ"),), "Feedback") + \
        f'<div class="narrow" style="padding-top:30px;padding-bottom:60px">{feedback_body(r)}</div>'
    pub_page(path, "ご意見を送る", "講座とサイトへの感想・要望・使いにくい所を、いつでも受け付けています。", body)
    # 紹介パートナー（アフィリエイト）プログラム（2026-12-14）
    path = "partner/index.html"; r = rel(path)
    pdesc = "宇宙・衛星データについて発信している方へ。講座を紹介すると、はじめの3か月はお支払い額の50%、そのあとは15%を、Stripe で自動でお送りします。"
    body = pagehead("紹介パートナー（アフィリエイト）プログラム", pdesc, ((r, "トップ"),), "Partner") + \
        f'<div class="narrow" style="padding-top:30px;padding-bottom:60px">{partner_body(r)}</div>'
    pub_page(path, "紹介パートナー（アフィリエイト）プログラム", pdesc, body)
    path = "ask/rate/index.html"; r = rel(path)
    body = pagehead("回答の評価", "", ((r, "トップ"), (f"{r}ask/", "AI に質問する")), "Ask") + \
        f'<div class="narrow" style="padding-top:30px;padding-bottom:60px">{rate_body(r)}</div>'
    pub_page(path, "回答の評価", "AI の回答の評価を記録します。", body, "ask/")

    # 有料顧問チャットの確認の画面（確認する人だけ。Claude の下書きを開いて、直して、送る）
    path = "advisor/desk/index.html"; r = rel(path)
    body = '<div class="desk-wrap"><h1 style="font-size:20px;margin:0 0 12px">顧問チャットの確認</h1><div id="desk" aria-live="polite"><p>読み込んでいます…</p></div></div>'
    pub_page(path, "顧問チャットの確認", "有料顧問チャットの回答の確認。", body, extra_head='<meta name="robots" content="noindex">\n',
             page="advisor-desk", scripts=("assets/store.js", "assets/sync.js", "assets/advisor.js"))

    # お問い合わせの確認の画面（確認する人だけ。解約・返金・ログインなど、自動で返さない問い合わせの下書きを直して送る。
    # 表と関数は supabase/support.sql、画面は assets/support.js、下書きは非公開のリポジトリの ops/support/）
    path = "support/desk/index.html"; r = rel(path)
    body = '<div class="desk-wrap"><h1 style="font-size:20px;margin:0 0 12px">お問い合わせの確認</h1><div id="desk" aria-live="polite"><p>読み込んでいます…</p></div></div>'
    pub_page(path, "お問い合わせの確認", "お問い合わせの回答の確認。", body, extra_head='<meta name="robots" content="noindex">\n',
             page="support-desk", scripts=("assets/store.js", "assets/sync.js", "assets/support.js"))

    # 独自資格の本試験の合否の判定（運営の人＝advisor_staff だけ。関数は supabase/exam_live.sql、画面は assets/exam-desk.js）
    path = "exam/desk/index.html"; r = rel(path)
    body = '<div class="desk-wrap"><h1 style="font-size:20px;margin:0 0 12px">検定の合否の判定</h1><div id="edesk" aria-live="polite"><p>読み込んでいます…</p></div></div>'
    pub_page(path, "検定の合否の判定", "検定の合否の判定。", body, extra_head='<meta name="robots" content="noindex">\n',
             page="exam-desk", scripts=("assets/store.js", "assets/sync.js", "assets/exam-desk.js"))

    # 運営の数字（運営の人＝advisor_staff だけ。会員数・売上・アクセス。数は supabase/metrics.sql の ops_dashboard）
    path = "admin/index.html"; r = rel(path)
    body = '<div class="desk-wrap"><h1 style="font-size:20px;margin:0 0 12px">運営の数字</h1><div id="dash" aria-live="polite"><p>読み込んでいます…</p></div></div>'
    pub_page(path, "運営の数字", "運営の数字。", body, extra_head='<meta name="robots" content="noindex">\n',
             page="ops-dash", scripts=("assets/store.js", "assets/sync.js", "assets/dash.js"))

    # 本（Kindle 版・紙の本）への入口（YouTube の概要欄・本の巻末などから来る。data/book.json）
    # kindle_url だけなら Amazon へそのまま送る。紙の本（paperback_url）もあれば、両方のボタンを出す
    book = json.loads((ROOT / "data" / "book.json").read_text(encoding="utf-8")) if (ROOT / "data" / "book.json").exists() else {}
    path = "book/index.html"; r = rel(path)
    ku, pu = book.get("kindle_url", ""), book.get("paperback_url", "")
    bt = esc(book.get("title", ""))
    if ku or pu:
        kinds = [x for x, u in (("Kindle 版", ku), ("紙の本", pu)) if u]
        bk = f'<p>「{bt}」は、Amazon で{"と".join(kinds)}を販売しています。</p><ul>'
        if ku:
            bk += f'<li>Kindle 版　{esc(book.get("price", ""))}</li>'
        if pu:
            bk += f'<li>紙の本（ペーパーバック）　{esc(book.get("paperback_price", ""))}</li>'
        bk += '</ul><p style="display:flex;gap:10px;flex-wrap:wrap">'
        if ku:
            bk += f'<a class="btn gold" href="{esc(ku)}" rel="noopener">Kindle 版を Amazon で見る</a>'
        if pu:
            bk += f'<a class="btn" href="{esc(pu)}" rel="noopener">紙の本を Amazon で見る</a>'
        bk += '</p>'
        if ku and not pu:
            bk += f'<script>location.replace({json.dumps(ku)})</script>'
        bk += f'<p>Web 講座の第1〜2章は、登録なしで無料で読めます。<a href="{r}learn/#ch01">第1章から読む</a></p>'
    else:
        bk = (f'<p>「{bt}」（Kindle 版 {esc(book.get("price", ""))}）は、Amazon で発売の準備中です。発売したら、このページから Amazon の商品ページへ進めます。</p>'
              f'<p>それまでは、Web 講座の第1〜2章を無料で読めます。</p>'
              f'<p><a class="btn gold" href="{r}learn/#ch01">無料で第1章から読む</a></p>')
    body = pagehead("本（Kindle 版・紙の本）", "", ((r, "トップ"),), "Book") + \
        f'<div class="narrow" style="padding-top:30px;padding-bottom:60px">{bk}</div>'
    pub_page(path, "本（Kindle 版・紙の本）", "「衛星データビジネスの基礎」（サテライトデータビジネス検定の対策テキスト）の Kindle 版と紙の本の案内。", body)

    # 営業の最初の連絡の配信停止（非公開のリポジトリの送信処理が、送る前に sales_optout を確かめる）
    path = "stop/index.html"; r = rel(path)
    body = pagehead("ご連絡の停止", "", ((r, "トップ"),), "Stop") + \
        f'<div class="narrow" style="padding-top:30px;padding-bottom:60px">{stop_body(r)}</div>'
    pub_page(path, "ご連絡の停止", "Satellite to Decision からのご案内を止めます。", body, extra_head='<meta name="robots" content="noindex">\n')

    # 特定商取引法に基づく表示・利用規約（販売を始める前に整える）
    path = "legal/index.html"; r = rel(path)
    body = pagehead("特定商取引法に基づく表示", "", ((r, "トップ"),), "Legal") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px"><div class="prose">
<table><tbody>
<tr><th>販売事業者</th><td>Spacify合同会社</td></tr>
<tr><th>運営統括責任者</th><td>代表社員　山田ゆうか</td></tr>
<tr id="address"><th>所在地</th><td>{esc(COMPANY["address"]) if COMPANY.get("address") else "ご請求があれば、遅滞なく開示します"}</td></tr>
<tr><th>電話番号</th><td>ご請求があれば、遅滞なく開示します。お問い合わせは、下のメールアドレスか<a href="{r}contact/">お問い合わせフォーム</a>からお願いします</td></tr>
<tr><th>メールアドレス</th><td>customer.hub@satellite-to-decision.com</td></tr>
<tr><th>サービス名</th><td>{SITE_NAME} 会員プラン（{COURSE_NAME}、衛星データビジネス活用講座、衛星データ解析エンジニア講座、観測・測位・通信・気象・衛星開発・宇宙輸送の講座、業界別 衛星データ利活用レポート、PDF版「衛星データビジネスの基礎」、サットAI）、衛星データビジネス活用検定〔仮〕、衛星データ解析実技検定 基礎級</td></tr>
<tr><th>販売価格</th><td>会員プランは月額 1,480円／月（税込）。1つの契約で、{COURSE_NAME}・衛星データビジネス活用講座・衛星データ解析エンジニア講座 超入門（全6回）、観測・測位・通信・気象・衛星開発・宇宙輸送の講座（地球観測の基礎・衛星測位の基礎・測位ビジネス活用・衛星通信の基礎・衛星通信ビジネス活用・気象衛星の基礎・気象データ活用・衛星開発の基礎・宇宙輸送の技術とビジネス）の会員向けの内容、業界別 衛星データ利活用レポート（公開中の全業界）、PDF版「衛星データビジネスの基礎」の受け取り、サットAI（AI に質問できるチャット。1日60回まで）を利用できます。本の特典コードで初めて申し込んだ方は、最初の30日が無料です（<a href="{r}terms/#book">利用規約 第14条の7</a>）。サットAIの特典コードで初めて申し込んだ方は、最初の6か月が月額740円（税込。半額）です（<a href="{r}terms/#satai-promo">利用規約 第14条の11</a>）<br>受験料（一回払い・税込）<br>衛星データビジネス活用検定〔仮〕　1,000円（1回ごと）<br>衛星データ解析実技検定 基礎級　9,200円（準備中のため、受付を止めています）<br>法人・自治体向けのサービス　個別のお見積り（<a href="{r}business/">法人の方へ</a>）<br>2026年12月14日までに申し込まれた契約（検定対策講座の買い切り3,800円・年額、ビジネス活用講座の月額・年額、業界別レポート 個人版、有料顧問チャットなど）は、そのときの料金と条件のまま続きます。新しい受付は終了しました</td></tr>
<tr><th>商品代金以外に必要な料金</th><td>インターネットの接続にかかる通信料は、お客様のご負担です</td></tr>
<tr><th>支払方法</th><td>クレジットカード（決済は Stripe を使います）。法人のお申し込みは、請求書払い（銀行振込）もできます（<a href="{r}business/#paperwork">法人の方へ</a>）</td></tr>
<tr><th>見積書・請求書・領収書</th><td>個人のお申し込みでも、見積書・請求書・領収書の発行が可能です。<a href="{r}contact/?kind=paperwork">お問い合わせ</a>から、お申し込みのメールアドレスと宛名を添えてご依頼ください</td></tr>
<tr><th>支払時期</th><td>申し込みのときに最初の料金をお支払いいただきます。その後は、契約が続くかぎり、1か月ごとに同じカードへ自動で請求します（前から年額プランの方は1年ごと）。受験料は、申し込みのときに一回だけお支払いいただきます</td></tr>
<tr><th>提供時期</th><td>会員プランは、決済が終わると、すぐに全講座の会員向けの内容・業界別レポート・サットAIを使えます。PDF版は、会員が<a href="{r}shop/pdf/">PDF版のページ</a>で受け取りを申し込むと、お名前と注文番号の透かしを入れたファイルを作り、メールとそのページでお渡しします（多くの場合1時間以内）。受験料は、決済が終わると受験番号と受験票を発行し、試験は当社がお知らせする受験期間に受けていただきます</td></tr>
<tr><th>契約の期間と自動更新</th><td>会員プランは1か月ごとに自動で更新します（前から年額プランの方は1年ごと）。解約しないかぎり続きます。前に申し込まれた検定対策講座の買い切りは自動で更新しません。使える期間は購入日から1年間で、次回の検定の日程が発表されたあとは「次回の試験日の90日後」と比べて遅い日までです</td></tr>
<tr><th>解約の方法</th><td>学習ページの<a href="{r}my/plan/">会員プラン</a>（前から有料顧問チャットを契約中の方は<a href="{r}my/advisor/">顧問チャット</a>）から、いつでも解約の手続きができます。次の更新日の前までに解約すると、その次からの料金はかかりません。解約しても、支払い済みの期間の終わりまでは使えます</td></tr>
<tr><th>返品・返金</th><td>デジタルの講座のため、申し込み後の返金はいたしません（期間の途中で解約した場合の日割りの返金もありません）。ただし、二重に決済された場合や、当社の不具合で使えない状態が続いた場合は、全額を返金します。受験料は、お申し込み（お支払い）のあとの取り消し・返金はできません。ただし、二重に決済された場合と、当社の都合で試験を中止した場合は全額を返金します（くわしくは各検定の<a href="{r}courses/marketer/exam/#rules">受験の決まり</a>）。前に購入された検定対策講座の買い切り、業界別レポートの買い切り、PDF版は、デジタルの商品のため、お支払いのあとの返品・返金はいたしません（ファイルが開けないなど当社の不具合のときは、直したものをお渡しするか全額を返金します）。ご連絡は上のメールアドレスまでお願いします</td></tr>
<tr><th>動作環境</th><td>最新版の Chrome、Safari、Edge、Firefox。スマートフォンとパソコンに対応しています</td></tr>
</tbody></table>
<p>note で販売する記事には、note の販売の条件が適用されます。</p>
</div></div>"""
    pub_page(path, "特定商取引法に基づく表示", "特定商取引法に基づく表示。", body)
    path = "terms/index.html"; r = rel(path)
    body = pagehead("利用規約", "Satellite to Decision の利用条件です。", ((r, "トップ"),), "Terms") + f"""
<div class="narrow" style="padding-top:30px;padding-bottom:60px"><div class="prose">
<p>この利用規約（以下「本規約」）は、Spacify合同会社（以下「当社」）が運営する {SITE_NAME}（以下「本サイト」）と、本サイトで提供する{COURSE_NAME}（以下「本講座」）の利用条件を定めるものです。本サイトを利用する方は、本規約に同意したうえで利用してください。</p>
<h2>第1条（適用）</h2><ol>
<li>本規約は、本サイトで提供するすべての内容と、その利用に適用します。無料で公開している部分の利用にも適用します。</li>
<li><a href="{r}legal/">特定商取引法に基づく表示</a>、申し込みの最終確認画面の表示、<a href="{r}privacy/">プライバシーポリシー</a>は、本規約の一部をなします。本規約とこれらの内容が異なる場合は、申し込んだ有料のサービスについては最終確認画面の表示を優先します。</li>
<li>本サイトは日本国内にお住まいの個人の方を対象としています。法人での利用は、当社と別に取り決めます。</li></ol>
<h2>第2条（言葉の意味）</h2><ol>
<li>「利用者」は、本サイトを利用するすべての方をいいます</li>
<li>「会員」は、本サイトにメールアドレスでログインした利用者をいいます</li>
<li>「有料会員」は、当社が定める料金を支払い、有料の範囲を利用できる会員をいいます</li>
<li>「有料の範囲」は、本講座の章、模擬試験などのうち、有料会員だけが利用できるものをいいます</li></ol>
<h2>第3条（本講座の性質）</h2><ol>
<li>本講座は、サテライトデータビジネス検定の受験準備のために当社が独自に作成した教材です。</li>
<li>本講座の問題は当社が独自に作成したもので、実際の検定の問題ではありません。</li>
<li>本講座は、検定の合格を保証するものではありません。</li></ol>
<h2>第4条（ログインとアカウント）</h2><ol>
<li>無料の範囲は、ログインしなくても利用できます。ログインすると、学習の記録をほかの端末と同じにできます。</li>
<li>ログインは、当社が定める方法（メールで届くリンクまたは番号）で行います。</li>
<li>会員は、登録したメールアドレスを自分で管理するものとします。アカウントを他人に使わせたり、譲ったり、貸したりすることはできません。</li>
<li>アカウントの管理が不十分なために生じた損害は、当社に故意または過失がある場合を除き、会員の負担とします。</li>
<li>未成年の方は、保護者の同意を得たうえで有料会員に申し込んでください。</li></ol>
<h2>第5条（有料会員）</h2><ol>
<li>有料会員の受付は、準備ができしだい始めます。受付を始める前に、料金、支払方法、更新、解約の方法を<a href="{r}legal/">特定商取引法に基づく表示</a>に掲載します。</li>
<li>有料会員の契約は、会員が申し込みの最終確認画面で内容、料金、更新と解約の条件を確かめ、本規約に同意して申し込み、決済が終わった時点で成立します。</li>
<li>料金は税込で表示します。支払いはクレジットカードで、決済は当社が委託する決済代行事業者（Stripe）を通じて行います。当社はカード番号を受け取りません。</li>
<li>有料会員の契約は、会員が解約するまで、申し込んだ期間（1か月。2026年12月14日までに年額で申し込んだ方は1年）ごとに自動で更新し、更新のたびに料金をお支払いいただきます。ただし、検定対策講座の買い切り（第14条の8）は自動で更新しません。</li>
<li>有料会員（会員プラン）は、1つの契約で、本サイトのすべての講座の会員向けの内容、業界別 衛星データ利活用レポート（第14条の4）、PDF版の受け取り（第14条の5）、サットAI（AI に質問できるチャット。会員の回数）を利用できます。検定の受験料（第14条の6）は別にお支払いいただきます。2026年12月14日までに講座ごとに申し込まれた契約（買い切り・年額・業界別レポート 個人版を含む）も、そのときの料金と期間のまま、同じ範囲を利用できます。</li></ol>
<h2>第6条（解約）</h2><ol>
<li>有料会員は、本サイトの会員用の画面から、いつでも解約できます。</li>
<li>解約すると次回から更新されません。支払い済みの期間の終わりまでは、有料の範囲を利用できます。</li></ol>
<h2>第7条（返金）</h2><ol>
<li>支払い済みの料金は、期間の途中で解約した場合も返金しません。</li>
<li>次の場合は、該当する料金の全額を返金します。<ol><li>二重に決済された場合</li><li>当社の不具合により、有料の範囲を利用できない状態が続いた場合</li></ol></li>
<li>返金は、お支払いに使ったクレジットカードへ行います。</li></ol>
<h2>第8条（禁止事項）</h2><p>利用者は、次のことをしてはなりません。</p><ol>
<li>本講座の文章、図、問題、解説を、当社の許可なく複製、転載、配布、販売、公衆への送信をすること（自分の学習のための私的な利用を除きます）</li>
<li>アカウントを複数人で共有すること、または有料の範囲を会員以外の人に見せる目的で使うこと</li>
<li>本講座の内容を生成AIの学習用データとして使うこと、または機械的な方法で大量に取り出すこと</li>
<li>本講座を、検定の公式教材や検定の運営団体が認めたものであるかのように紹介すること</li>
<li>本サイトの運営を妨げること、当社のシステムに不正にアクセスすること、決済を不正に行うこと</li>
<li>ほかの利用者、当社、第三者の権利を侵害すること</li>
<li>法令や公序良俗に反すること</li></ol>
<h2>第9条（違反への対応）</h2><ol>
<li>利用者が本規約に違反したときは、当社はその利用者のアカウントの利用を止めたり、アカウントを削除したりすることがあります。</li>
<li>前項の場合、支払い済みの料金は返金しません。ただし、法令で返金が必要な場合を除きます。</li></ol>
<h2>第10条（知的財産権）</h2><ol>
<li>本講座の文章、図、問題、解説その他の内容の著作権その他の権利は、当社または正当な権利者に帰属します。</li>
<li>本サイトの利用は、利用者本人が自分の学習のために閲覧する権利を得るもので、著作権その他の権利を移すものではありません。</li>
<li>出典として示した資料の権利は、それぞれの権利者に帰属します。</li></ol>
<h2>第11条（内容の正確さ）</h2><ol>
<li>当社は、公開されている一次資料にもとづいて内容を作成し、出典と確認日を示すよう努めます。</li>
<li>宇宙政策、法令、各社のサービスなどは変わることがあります。内容は確認日の時点の情報で、最新であることを保証するものではありません。</li>
<li>誤りが見つかった場合、当社は内容を直します。誤りに気づいたときは、<a href="{r}contact/">お問い合わせ</a>からお知らせください。</li></ol>
<h2>第12条（サービスの変更・中断・終了）</h2><ol>
<li>当社は、内容の改善その他必要な場合に、本講座の内容を変えることがあります。有料の範囲を減らす変更をする場合は、事前に本サイトでお知らせします。</li>
<li>当社は、システムの保守、障害、災害その他やむを得ない場合に、本サイトを一時的に止めることがあります。</li>
<li>当社が本サイトの提供を終える場合は、30日以上前に本サイトでお知らせし、有料会員の更新を止めます。支払い済みの期間が残っていても、料金の返金は行いません。</li></ol>
<h2>第13条（責任の範囲）</h2><ol>
<li>当社は、本サイトに関して利用者に生じた損害について、当社に故意または重大な過失がある場合を除き、次の額を上限として責任を負います。<ol><li>有料の範囲に関する損害は、損害が生じた月（年額の場合はその年）に、その利用者が当社に支払った料金の額</li><li>無料の範囲に関する損害は、通常生じる直接の損害の範囲</li></ol></li>
<li>当社に故意または重大な過失がある場合は、前項の上限は適用しません。</li>
<li>当社は、利用者の通信環境、端末、外部のサービス（メール、決済の Stripe など）の不具合で生じた損害について、当社に故意または過失がない限り責任を負いません。</li></ol>
<h2>第14条（個人情報、学習の記録、お知らせのメール）</h2><ol>
<li>当社は、利用者の個人情報を<a href="{r}privacy/">プライバシーポリシー</a>に従って扱います。</li>
<li>学習の記録は、本サイトの<a href="{r}my/settings/">記録と設定</a>から消せます。会員の情報をすべて消したいときは、<a href="{r}contact/">お問い合わせ</a>からご連絡ください。有料会員の期間中に会員の情報を消すと有料の範囲も利用できなくなり、この場合の料金は返金しません。購入の記録は、法令で保存が求められる期間、当社が保管します。</li>
<li>ログイン、申し込み、更新、解約など、取引に必要なメールは、会員の同意なく送ります。新しい章や講座のお知らせは、同意した方にだけ送り、いつでも止められます。</li></ol>
<h2 id="referral">第14条の2（友だちの紹介）</h2><ol>
<li>ログインした利用者は、学習ページで自分の紹介のリンクを作れます。</li>
<li>紹介のリンクから来た方が、どの講座の有料会員にもなったことがない状態で、60日以内に初めて有料会員に申し込んだときは、その方の初回のお支払いを560円（税込）引きます。</li>
<li>前項の申し込みのお支払いが済んだときは、紹介した利用者に560円分の割引を付けます。割引は、紹介した利用者の次回以降の会員料金のお支払いから引きます。紹介した利用者が有料会員でないときは、有料会員になったときに付けます。現金に換えることはできません。</li>
<li>自分自身を紹介すること、同じ人が複数のアカウントを作って紹介すること、その他不正な方法で割引を受けることはできません。当社は、不正があったときは割引を取り消すことがあります。</li>
<li>当社は、紹介の割引の額や条件を変えたり、紹介の仕組みを終えたりすることがあります。その場合は、事前に本サイトでお知らせします。すでに付いた割引は取り消しません。</li></ol>
<h2 id="advisor">第14条の3（有料顧問チャット）</h2><ol>
<li>個人向けの有料顧問チャットの新しい受付は、2026年12月15日に終了しました。すでに契約中の方は、解約するまで本条のとおり利用できます。</li>
<li>有料顧問チャットは、衛星データの利活用についての質問に、当社が文章でお答えする月額のサービスです。料金と質問の数は<a href="{r}legal/">特定商取引法に基づく表示</a>と申し込みの画面のとおりです。質問の数は毎月1日から末日までで数え、残りは翌月に繰り越しません。</li>
<li>回答は、AI（Claude）が講座の本文と公開の資料をもとに下書きを作り、当社の担当者が確かめて直してからお送りします。質問の本文は、下書きを作るために AI の提供者に送ります（メールアドレスは送りません）。</li>
<li>当社は、質問を受け取ってから3営業日以内（土日祝日と年末年始を除く）に回答するよう努めます。</li>
<li>回答は、質問の時点で当社が確かめられた情報にもとづく参考の情報です。特定の会社・製品の推薦、法律・契約・税務の個別の判断、本試験の問題や正解の予想はいたしません。回答を使った判断と、その結果の責任は利用者が負うものとし、当社の責任は第13条のとおりとします。</li>
<li>利用者は、他人の個人情報や、第三者に対して秘密を守る義務のある情報を質問に書かないでください。</li>
<li>解約、返金、禁止事項は、有料会員と同じく第6条から第9条のとおりとします。</li></ol>
<h2 id="report">第14条の4（業界別 衛星データ利活用レポート）</h2><ol>
<li>個人では、会員プラン（第5条）で公開中のレポートをすべて読めます（以下、個人で読むものを「個人版」といいます）。2026年12月14日までに申し込まれた個人版の月額のプランと1業界の買い切りは、そのときの条件のまま読めます。月額のプランの更新と解約は、会員プランと同じです（第5条、第6条）。</li>
<li>個人版は、読む本人が自分の仕事や学習のために読むためのものです。社内での共有、資料への転載、第三者への配布はできません（引用の範囲を除く）。社内で共有するときは法人版をお申し込みください。</li>
<li>購入した本人は、本文をテキストで保存し、自分が使う生成AI（ChatGPT、Claude など）に読み込ませて、自分の仕事や学習に使うことができます。ただし、AI の学習用のデータとして第三者に渡すこと、AI を使って本文を他人が読める形で公開・配布することはできません。</li>
<li>レポートは公開情報をもとに出典を付けて書きますが、内容の正確さ・完全さや、特定の目的への適合を保証するものではありません。特定の事業者や製品をすすめるものでもありません。</li>
<li>前に購入された買い切りはデジタルの商品のため、お支払いのあとの返金はお受けしていません。ただし当社の都合で読めなくなったときは、全額をお返しします。</li></ol>
<h2 id="pdf">第14条の5（PDF版）</h2><ol>
<li>PDF版は、本講座の内容を1冊にまとめた電子ファイルです。会員プランの会員は、会員の期間中に1回、受け取りを申し込めます。2026年12月14日までに単品で購入された方も、今までどおりダウンロードし直せます。</li>
<li>当社は、受け取る方（購入した方）のお名前と注文番号を各ページに入れたファイルをお渡しします。ファイルは、その本人が読むためにだけ使えます。会員プランを解約したあとも、本人が読むために使い続けられます。複製して他人に渡すこと、共有の場所やインターネットに置くこと、社内で共有することはできません。</li>
<li>前項に反する使い方が見つかったときは、当社は以後のダウンロードを止め、損害の賠償を求めることがあります。</li></ol>
<h2 id="exam">第14条の6（検定の受験）</h2><ol>
<li>衛星データビジネス活用検定〔仮〕と衛星データ解析実技検定 基礎級の受験料は、お申し込みのときに一回だけお支払いいただきます。</li>
<li>お申し込み（お支払い）のあとは、利用者の都合による取り消し・返金はできません。受験しなかった場合も同じです。</li>
<li>当社の都合で試験を中止した場合は、受験料の全額を返金します。返金に代えて次の回への振り替えを希望された方は、次の回に振り替えます。試験の日程を変える場合も、変えたあとの日程で受けられない方には全額を返金します。</li>
<li>二重に決済された場合は、重なった分の全額を返金します。</li>
<li>そのほかの受験の決まりは、各検定の<a href="{r}courses/marketer/exam/#rules">受験の決まり</a>のとおりとします。</li></ol>
<h2 id="book">第14条の7（本の特典）</h2><ol>
<li>当社の本（Kindle 版、紙の本、PDF 版）の巻末に載せた特典コードを入れて、会員プランに初めて申し込んだ方は、お申し込みの日から30日間を無料で使えます。</li>
<li>31日目から、会員プランの料金がかかり、そのあとは第5条のとおり自動で更新されます。無料の期間中に解約したときは、料金はかかりません。</li>
<li>特典は1人1回までです。以前に会員プランを契約したことがある方は使えません。当社は、特典の内容を変えたり終えたりすることがあります。その場合も、すでに始まった無料の期間はそのまま使えます。</li></ol>
<h2 id="buyout">第14条の8（検定対策講座の買い切り）</h2><ol>
<li>検定対策講座の買い切り（3,800円・税込）の新しい受付は、2026年12月15日に終了しました。本条は、それまでに買い切りで申し込まれた方に適用します。買い切りは自動で更新しません。</li>
<li>買い切りで使える期間は、お支払いの日から1年間です。サテライトデータビジネス検定の次回の日程が発表されたときは、「次回の試験日の90日後」と比べて遅い日まで延ばします。期間を短くすることはありません。</li>
<li>期間が終わったあとも続けて使うときは、あらためて会員プランをお申し込みください。</li>
<li>買い切りはデジタルの商品のため、お支払いのあとの返金はお受けしていません。ただし、第7条第2項の場合は全額を返金します。</li>
</ol>
<h2 id="partner">第14条の9（紹介パートナー）</h2><ol>
<li>紹介パートナー（以下「パートナー」）は、本サイトで申し込み、本条に同意して登録された方で、自分の紹介のリンクまたは紹介のコード（以下「紹介のリンク等」）を使って本サイトの有料のサービスを紹介する方をいいます。当社は、申し込みの内容を確かめてから登録することや、登録のあとで発信の内容が本条に合わないと判断したときに登録を取り消すことがあります。その理由はお知らせしないことがあります。</li>
<li>紹介のリンク等から来た方が60日以内に本サイトで初めてお支払いをしたとき、その方（以下「紹介された方」）はそのパートナーの紹介として記録します。紹介された方のお支払いのうち、会員プラン（2026年12月14日までに申し込まれた買い切り・業界別レポート 個人版・PDF版を含む）と受験料のお支払い（有料顧問チャットと法人の契約を除く）に対して、当社はパートナーに報酬を支払います。</li>
<li>報酬の率は、<a href="{r}partner/">紹介パートナーのページ</a>に載せたとおりとします（紹介された方の最初のお支払いから3か月のあいだのお支払いは50%、そのあとは15%）。報酬は、お支払い額（税込・割引のあとの額）に率をかけ、1円未満を切り捨てて計算します。当社は率を変えることがあり、その場合は事前にパートナーに知らせます。変える前のお支払いの報酬は、変える前の率で計算します。</li>
<li>報酬は、お支払いから14日を過ぎて、返金やカードの支払いへの異議申し立てがないものについて、決済サービス Stripe を通して、パートナーが Stripe で登録した口座に送ります。パートナーは、Stripe の利用規約に同意し、本人確認と口座の登録を自分で行います。送ったあとにお支払いの返金などがあったときは、当社は次の報酬から差し引くことがあります。</li>
<li>パートナーは、紹介のリンク等を載せた投稿・動画・記事などに、広告であることが分かる表示（「PR」「広告」など）を、見てすぐ分かる所に必ず入れます。パートナーは、合格・転職・収入などの結果を約束する表示、当社の講座や認定をほかの団体の公式・公認・監修のように見せる表示、事実と違う表示、迷惑メールや無差別な書き込み、当社やサイトの名前での検索広告をしてはなりません。</li>
<li>パートナー自身や家族の申し込み、複数のアカウント、その他不正な方法による報酬は支払いません。前項または本項に反したときは、当社は、報酬の支払いを止め、支払った報酬の返還を求め、パートナーの登録を取り消すことができます。</li>
<li>報酬にかかる税の申告は、パートナーが自分で行います。当社は、紹介された方の名前やメールアドレスをパートナーに知らせません。</li>
<li>当社は、事前に本サイトで知らせたうえで、紹介パートナーの仕組みを終えることがあります。終える前に付いた報酬は、本条のとおり支払います。</li></ol>
<h2 id="space">第14条の10（サットSPACE）</h2><ol>
<li>サットSPACE は、会員プランの方（当社が別に定めるときは、そのほかの登録者）が、プロフィールと当社の用意したラベルでお互いを探し、つながりの申請と承認のあとにメッセージをやりとりする交流の場です。</li>
<li>利用者は、自分と所属について正しい内容を載せます。他人や実在しない会社・団体になりすましてはいけません。所属の確認済みの印は、当社が確かめた方にだけ付けます。</li>
<li>利用者は、同じ文面の申請やメッセージを多くの方に送る営業・勧誘、断られた方への繰り返しの申請、いやがらせ、法令や公序良俗に反する内容の送信、マルチ商法などへの誘い、本サイトの外の連絡先を集めることだけを目的とした利用をしてはいけません。</li>
<li>取引・契約・出資・業務の委託などは、利用者どうしの責任で行うものとし、当社は仲介・紹介・保証をせず、利用者のあいだの争いに責任を負いません。当社は、職業紹介や求人・求職の情報の提供を行いません。</li>
<li>当社は、通報があったときや決まりに反すると判断したとき、プロフィールやメッセージの内容を確かめ、事前に知らせることなく、表示を止めたり、利用を止めたりすることがあります。</li>
<li>申請の数やメッセージの数などの上限は、<a href="{r}space/">サットSPACE のページ</a>に載せたとおりとし、当社が変えることがあります。検索の並び順は、ログイン・登録・更新の新しい順などの決まった基準によるもので、当社が選んで上に出すことはしません。</li></ol>
<h2 id="satai-promo">第14条の11（サットAIの特典）</h2><ol>
<li>サットAIの無料の質問を使い切った方に、当社は特典コードをお知らせすることがあります。そのコードを入れて会員プランに初めて申し込んだ方は、最初の6か月の料金が半額（月額740円・税込）になります。</li>
<li>7か月目から、会員プランの料金（月額1,480円・税込）がかかり、そのあとは第5条のとおり自動で更新されます。6か月のあいだに解約したときは、次の更新日からは請求されません。</li>
<li>特典は1人1回までです。以前に会員プランを契約したことがある方は使えず、友だちの紹介・本の特典・紹介パートナーの割引とは重ねて使えません。当社は、特典の内容を変えたり終えたりすることがあります。その場合も、すでに始まった半額の期間はそのまま続きます。</li></ol>
<h2>第15条（反社会的勢力の排除）</h2><p>利用者は、暴力団、暴力団員その他の反社会的勢力に当たらないこと、これらと関係を持たないことを約束します。当社は、利用者がこれに反すると分かった場合、事前に知らせることなくアカウントの利用を止め、契約を解除できます。</p>
<h2>第16条（権利の譲渡の禁止）</h2><p>利用者は、本規約にもとづく地位や権利を、当社の書面による同意なく第三者に譲ったり、担保に入れたりすることはできません。</p>
<h2>第17条（規約の変更）</h2><ol>
<li>当社は、民法第548条の4の定めに従い、本規約を変更することがあります。</li>
<li>変更する場合は、変更すること、変更後の内容、効力が生じる日を、その日より前に本サイトでお知らせします。有料会員に不利な変更の場合は、効力が生じる日の14日以上前にお知らせし、登録されたメールアドレスにも連絡します。</li></ol>
<h2>第18条（一部が無効となった場合）</h2><p>本規約の一部が法令により無効とされた場合でも、残りの部分は引き続き効力を持ちます。</p>
<h2>第19条（準拠法と裁判所）</h2><p>本規約は日本法に従って解釈します。本サイトに関して争いが生じ、裁判で解決する必要がある場合は、法令で定める裁判所のほか、東京地方裁判所または東京簡易裁判所に訴えを起こすことができるものとします。</p>
<h2>第20条（お問い合わせ）</h2><p>本サイトについてのお問い合わせは、<a href="{r}contact/">お問い合わせフォーム</a>、または customer.hub@satellite-to-decision.com までお送りください。</p>
<p style="color:var(--muted);font-size:13px">Spacify合同会社（東京都台東区）<br>2026年12月6日制定。改定は2026年12月8日（第14条の2、第14条の3、第14条の4、第14条の5を追加。第14条の4に生成AIでの利用を追加、第14条の7を追加）、2026年12月14日（第14条の9〔紹介パートナー〕を追加）、2026年12月15日（会員プランを月額1,480円の1つにまとめ、全講座・業界別レポート・PDF版・サットAIを含めた。第5条、第14条の3〜5、第14条の7〜9を改定）、2026年12月19日（第14条の11〔サットAIの特典〕を追加）</p>
</div></div>
"""
    pub_page(path, "利用規約", "利用規約。", body)



def build_login():
    """ログインの画面（メールのリンクか6桁の番号でログインする）。"""
    path = "login/index.html"; r = rel(path)
    body = pagehead("ログイン", "メールアドレスだけでログインできます。ほかの端末でも、学習の続きから始められます。", ((r, "トップ"),), "Login") + \
        '<div class="narrow" style="padding-top:30px;padding-bottom:70px"><section class="panel login-box" id="login" aria-live="polite"><p>読み込んでいます…</p></section>' + \
        '<noscript><p>ログインには JavaScript を有効にしてください。</p></noscript></div>'
    pub_page(path, "ログイン", "Satellite to Decision の学習ページへのログイン。", body,
             extra_head='<meta name="robots" content="noindex">\n', page="login", scripts=("assets/store.js", "assets/sync.js", "assets/login.js"))


def write_readings():
    """音声の読み替え表（scripts/audio_readings.yaml）のうち card: true の言葉を、暗記カードの「読み方」に渡す（learn/readings.js）。
    読み方のもとは yaml の1か所だけ。音声（make_audio.py）とカード（learn/drill.js）が同じ表を見る"""
    rows = (yaml.safe_load((ROOT / "scripts" / "audio_readings.yaml").read_text(encoding="utf-8")) or {}).get("readings", [])
    cards = [[str(r.get("word", r["from"])), str(r.get("say", r["to"]))] for r in rows if isinstance(r, dict) and r.get("card")]
    (OUT / "learn" / "readings.js").write_text("window.SDB_READINGS = " + json.dumps(cards, ensure_ascii=False) + ";\n", encoding="utf-8")



def colon_check():
    """全角のコロン「：」を、サイトのページの文に使わない（2026-12-15 佐藤さんの決定「本文以外のサイトページも消したい」）。
    作ったページの見える文に残っていたら、場所を出す（ビルドは止めない）。旧サイトから取り込む記事・動画のページは、旧サイトのリポジトリで直すので数えない"""
    hits = []
    for f in sorted(OUT.rglob("*.html")):
        rel_path = f.relative_to(OUT).as_posix()
        if rel_path.startswith(("articles/", "videos/", "news/20", "admin/", "exam/desk/", "support/desk/", "advisor/desk/")):
            continue
        s = re.sub(r"<script.*?</script>|<style.*?</style>|<!--.*?-->", "", f.read_text(encoding="utf-8"), flags=re.S)
        s = html.unescape(re.sub(r"<[^>]+>", " ", s))
        hits += [(rel_path, m.group(0)) for m in re.finditer(r".{0,15}：.{0,15}", s)]
    if hits:
        print(f"全角のコロン「：」が、ページの文に {len(hits)} か所あります（文にするか、全角の空白・改行にする）")
        for p, x in hits[:10]:
            print(f"  {p}  {x.strip()}")


def main():
    global VARS
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    for d in ("assets", "course", "learn"):
        shutil.copytree(ROOT / d, OUT / d, dirs_exist_ok=True)
    write_readings()
    (OUT / "learn" / "videos.js").write_text("window.SDB_VIDEOS = {};\n", encoding="utf-8")   # 旧サイトが無いときの空。あれば write_step_videos が上書き
    (OUT / "manifest.webmanifest").write_text(json.dumps(MANIFEST, ensure_ascii=False, indent=1), encoding="utf-8")
    (OUT / "assets" / "icon.svg").write_text(LOGO.replace('aria-hidden="true"', 'xmlns="http://www.w3.org/2000/svg"'), encoding="utf-8")
    notices = json.loads((ROOT / "data" / "notices.json").read_text(encoding="utf-8"))
    o = build_outline()

    arts, vids = [], []
    if CONTENT.exists():
        vf = CONTENT / "_variables.yml"
        VARS = yaml.safe_load(vf.read_text(encoding="utf-8")) if vf.exists() else {}
        vids = videos_index()
        case_vids = {v["name"][8:]: v for v in vids if v["name"].startswith("usecase-") and v["lang"] == "ja"}
        arts = collect_articles(case_vids)
        build_articles(arts, vids)
        # 分野の講座の紹介に出す「この分野の新しいニュース・活用事例」（scripts/fields.py。2026-12-17 成長の打ち手）
        for a in arts:
            if a["kind"] in ("cases", "news"):
                for f in fields_of(f"{a['title']} {a.get('sub', '')} {a.get('desc', '')}"):
                    FIELD_ARTS.setdefault(f, []).append(a)
        build_videos(vids)
        write_step_videos(vids)
        # 新しい記事を、お知らせにも少しだけ出す
        fo = lambda a: fields_of(f"{a['title']} {a.get('sub', '')} {a.get('desc', '')}")
        for a in arts[:3]:
            notices.append({"date": a["date"], "kind": "新着記事", "akind": a["kind"], "title": a["title"], "url": a["url"], "fields": fo(a)})
        # お知らせのページ（news/）には、活用事例と業界ニュースを、それぞれ新しい順に NEWS_PER_KIND 本まで並べる
        shown = {a["url"] for a in arts[:3]}
        for k in ("cases", "news"):
            for a in [a for a in arts[3:] if a["kind"] == k][:NEWS_PER_KIND - sum(1 for b in arts[:3] if b["kind"] == k)]:
                NEWS_EXTRA.append({"date": a["date"], "kind": "新着記事", "akind": a["kind"], "title": a["title"], "url": a["url"], "fields": fo(a)})
                shown.add(a["url"])
        # 測位・通信・気象・政策の記事は少ないので、分野で絞ったときだけ、それより前の記事も出す（more。「すべての分野」では隠す）
        for a in arts:
            if a["kind"] in ("cases", "news") and a["url"] not in shown and {"gnss", "com", "wx", "pol"} & set(fo(a)):
                NEWS_EXTRA.append({"date": a["date"], "kind": "新着記事", "akind": a["kind"], "title": a["title"], "url": a["url"], "fields": fo(a), "more": True})
    else:
        print("記事の取り込み元がありません：", CONTENT)
        write("assets/articles.js", "window.ARTICLES = [];\n")
    notices.sort(key=lambda x: x["date"], reverse=True)
    write("assets/notices.js", "// 自動で作る（scripts/build.py、data/notices.json）\nwindow.NOTICES = " + json.dumps(notices, ensure_ascii=False) + ";\n")
    build_public(o, arts, vids)
    build_brand(notices)
    build_brand_pages(notices)
    build_member()
    build_learn()
    build_login()
    certs.build(sys.modules[__name__])
    certs.build_exam(sys.modules[__name__])
    certs.build_learn(sys.modules[__name__])
    fields.build(sys.modules[__name__])
    usetime.build(sys.modules[__name__])
    rfp.build(sys.modules[__name__])
    flood.build(sys.modules[__name__])
    answers.build(sys.modules[__name__])
    buildings.build(sys.modules[__name__])
    lab.build(sys.modules[__name__])
    insar.build(sys.modules[__name__])
    maps.build(sys.modules[__name__])
    space.build(sys.modules[__name__])
    intl.build(sys.modules[__name__])
    (OUT / ".nojekyll").write_text("", encoding="utf-8")
    # sitemap.xml（Search Console に、このアドレスを送る）
    urls = "".join(f"<url><loc>{esc(u)}</loc></url>\n" for u in sorted(set(SITEMAP)))
    (OUT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                     + urls + "</urlset>\n", encoding="utf-8")
    # robots.txt（2026-12-14 成長の打ち手。無いと 404 のページが返り、sitemap の場所も伝わらない。noindex のページは中を読んでもらうため Disallow しない）
    (OUT / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {SITE_URL.rstrip('/')}/sitemap.xml\n", encoding="utf-8")
    # Search Console の所有権の確認（2026-12-14。新しいアドレスの URL プレフィックスのプロパティ。確認のあとも消さない）
    (OUT / "google45a31651b50b2685.html").write_text("google-site-verification: google45a31651b50b2685.html", encoding="utf-8")
    # 迷子のページ。どのアドレスで出るか分からないので、リンクはサイトのいちばん上からの絶対パスで書く
    B = BASE
    cloud = ('<svg viewBox="0 -50 520 270" width="420" aria-hidden="true" class="nf-cloud">'
             '<path d="M120 170h300a60 60 0 0 0 0-120 80 80 0 0 0-150-20 70 70 0 0 0-130 40 50 50 0 0 0-20 100z" fill="#eef3f8" stroke="#c9d6e3" stroke-width="2"/>'
             '<path d="M60 190h200a40 40 0 0 0 0-80 55 55 0 0 0-100-12 46 46 0 0 0-90 30 32 32 0 0 0-10 62z" fill="#f7f9fb" stroke="#c9d6e3" stroke-width="2"/>'
             '<circle cx="470" cy="30" r="6" fill="#e0a21b"/><ellipse cx="300" cy="40" rx="230" ry="34" fill="none" stroke="#12314f" stroke-opacity=".15" stroke-dasharray="2 7" transform="rotate(-6 300 40)"/></svg>')
    write("404.html", head("ページが雲に隠れています", "", B) + f"""<body class="brand">
<main class="nf"><div class="in">
  {cloud}
  <p class="b-eyebrow">404 NOT FOUND</p>
  <h1>このページは、<br>雲に隠れて見えません。</h1>
  <p class="nf-lead">光学衛星は、雲の下を写せません。<br>自分で電波を出すSARなら、見えたかもしれません。</p>
  <p class="nf-sub">アドレスが変わったか、なくなったページのようです。</p>
  <nav class="nf-links" aria-label="ほかのページへ"><a class="btn" href="{B}">トップへ戻る</a><a class="btn line" href="{B}learn/#ch05/sar">SARのしくみを学ぶ（第5章）</a></nav>
</div></main>
</body></html>""")
    colon_check()
    print(f"できました：記事 {len(arts)} 本（ニュース {sum(a['kind'] == 'news' for a in arts)}・事例 {sum(a['kind'] == 'cases' for a in arts)}・レポート {sum(a['kind'] == 'reports' for a in arts)}）、動画 {len(vids)} 本")


if __name__ == "__main__":
    main()
