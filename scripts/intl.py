"""日本語以外の言語のページ（/en/ など）。scripts/build.py が呼ぶ。

言語を足すとき：
  1. i18n/<言語>.json を作る（ui＝学習画面の文言、site＝入口のページの文言。en.json と同じ形）
  2. course/<言語>/ に course.js・glossary.js・chapters/ を置く（日本語の講座の訳。無料の範囲だけ）
  3. 図の訳は assets/fig/<言語>/chNN/*.svg（ビルドで course/<言語>/figdata.js にまとめる）
  4. 下の LANGS の ready を True にする
ready が False の言語は、言語のメニューに「予定」として出すだけで、ページは作らない。
会員の章（第3〜11章）と模擬試験の訳は、原稿と同じく公開リポジトリに置かない。
"""
import base64
import html
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
from site_conf import SITE_URL  # noqa: E402

# (言語のコード, メニューに出す名前, 公開しているか)。順はメニューの並び。中国語・韓国語・インドネシア語・ベトナム語・タイ語は予定（2026-12-08）
LANGS = [
    ("ja", "日本語", True),
    ("en", "English", True),
    ("zh", "简体中文", False),
    ("ko", "한국어", False),
    ("id", "Bahasa Indonesia", False),
    ("vi", "Tiếng Việt", False),
    ("th", "ไทย", False),
]
SOON = {"ja": "予定", "en": "Coming soon"}


def ready_langs():
    return [c for c, _, ok in LANGS if ok and c != "ja"]


def lang_home(code):
    return "" if code == "ja" else code + "/"


def lang_items(r, cur):
    """言語の一覧（公開している言語はリンク、予定の言語は押せない形）"""
    return "".join(
        (f'<a href="{r}{lang_home(c)}" lang="{c}" hreflang="{c}"{" aria-current=\"true\"" if c == cur else ""}><span>{n}</span></a>' if ok else
         f'<span class="dd-soon" lang="{c}"><span>{n}</span><small>{SOON.get(cur, SOON["en"])}</small></span>')
        for c, n, ok in LANGS)


def lang_menu(r, cur, ico):
    """右上のメニューに置く言語の切り替え（「学ぶ」と同じドロップダウンの作り）"""
    name = dict((c, n) for c, n, _ in LANGS)[cur]
    head = "言語 / Language" if cur == "ja" else "Language / 言語"
    items = lang_items(r, cur)
    return (f'<div class="dd lang-dd"><a href="{r}{lang_home(cur)}" aria-haspopup="true" aria-label="{head}">{ico("globe")}<span>{name}</span>'
            f'<svg class="dd-caret" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3"/></svg></a>'
            f'<div class="dd-menu" role="menu"><p class="dd-head">{head}</p>{items}</div></div>')


def alternates(path_ja="", path_intl=""):
    """hreflang の組（トップどうし）。日本語を x-default にする"""
    out = [f'<link rel="alternate" hreflang="ja" href="{SITE_URL}{path_ja}">',
           f'<link rel="alternate" hreflang="x-default" href="{SITE_URL}{path_ja}">']
    out += [f'<link rel="alternate" hreflang="{c}" href="{SITE_URL}{c}/{path_intl}">' for c in ready_langs()]
    return "\n".join(out) + "\n"


def load_course(code):
    """course/<言語>/course.js の COURSE を JSON で読む（目次をページに出すため）"""
    js = ROOT / "course" / code / "course.js"
    out = subprocess.check_output(["node", "-e", "global.window={};require(process.argv[1]);process.stdout.write(JSON.stringify(window.COURSE))", str(js)])
    return json.loads(out)


def figdata(code):
    """assets/fig/<言語>/ の SVG を、学習画面が読む window.FIGDATA にまとめる（日本語の course/figdata.js と同じ形）"""
    base = ROOT / "assets" / "fig" / code
    d = {}
    for p in sorted(base.rglob("*.svg")) if base.exists() else []:
        key = "assets/fig/" + code + "/" + p.relative_to(base).as_posix()
        d[key] = "data:image/svg+xml;base64," + base64.b64encode(p.read_bytes()).decode()
    return "// 自動で作る（scripts/intl.py）\nwindow.FIGDATA = Object.assign(window.FIGDATA || {}, " + json.dumps(d) + ");\n"


def esc(s):
    return html.escape(str(s), quote=True)


def head(code, title, desc, r, extra=""):
    return f"""<!doctype html>
<html lang="{code}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="icon" href="{r}assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{r}assets/site.css">
{extra}</head>
"""


def members_box(M):
    """営業の最初の連絡（英語）で招いた会社の人への説明。?from=mail-sales… か #members のときだけ見せる（ふだんは hidden）。
    運営・監修の機関名は data/team.json から（show が false なら出さない）。2026-12-18 成長の打ち手"""
    if not M:
        return ""
    team = ""
    try:
        T = json.loads((ROOT / "data" / "team.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        T = {}
    if T.get("show") and T.get("orgs"):
        names = [M.get("orgs_en", {}).get(o, o) for o in T["orgs"]]
        orgs = ", ".join(names[:-1]) + " and " + names[-1] if len(names) > 1 else names[0]
        team = f'<h3>{esc(M["team_h"])}</h3><p>{esc(M["team"].format(orgs=orgs))}</p>'
    offer = "".join(f"<li>{esc(x)}</li>" for x in M["offer"])
    return (f'<section class="panel" id="members" hidden style="border:2px solid #e0a21b"><h2>{esc(M["h"])}</h2><p>{esc(M["lead"])}</p>'
            f'<h3>{esc(M["ask_h"])}</h3><p>{esc(M["ask"])}</p><h3>{esc(M["offer_h"])}</h3><ul>{offer}</ul>'
            f'<p class="note">{esc(M["fine"])}</p><h3>{esc(M["reply_h"])}</h3><p>{M["reply"]}</p>{team}</section>\n')


def build_landing(B, code, S, course):
    """言語のトップ（講座の紹介・無料の範囲への入口・待機リスト・ご意見・プライバシー）"""
    path = f"{code}/index.html"
    r = "../"
    ico = B.ico
    chs = "".join(
        f'<li><b>{esc(S["chapter"].format(n=c["no"]))}</b> {esc(c["title"])}'
        f'{" <small class=\"tag-free\">" + esc(S["free_tag"]) + "</small>" if c.get("file") else " <small class=\"tag-soon\">" + esc(S["soon_tag"]) + "</small>"}</li>'
        for c in course["chapters"])
    cards = "".join(f'<a class="i-card" href="{u}"><b>{esc(t)}</b><span>{esc(d)}</span><em>{esc(l)} →</em></a>' for u, t, d, l in S["cards"])
    nav = (f'<a href="learn/">{esc(S["nav_course"])}</a><a href="learn/#glossary">{esc(S["nav_glossary"])}</a>'
           f'<a href="learn/#quiz">{esc(S["nav_quiz"])}</a>{lang_menu(r, code, ico)}<a class="btn gold" href="learn/">{esc(S["nav_start"])}</a>')
    members = members_box(S.get("members"))
    body = f"""<body class="pub intl" data-root="{r}">
<header class="pub-head"><div class="in">
  <a class="logo" href="./">{B.LOGO}<span><b>{B.SITE_NAME}</b><small>{esc(S["brand"])}</small></span></a>
  <button class="menu-btn" type="button" aria-expanded="false" onclick="document.body.classList.toggle('menu-open');this.setAttribute('aria-expanded',document.body.classList.contains('menu-open'))">{ico('menu')}{esc(S["menu"])}</button>
  <nav class="pub-nav" aria-label="{esc(S["menu"])}">{nav}</nav>
</div></header>
<main>
<div class="pagehead">{B.ORBIT}<div class="wrap">
  <p class="eyebrow">SATELLITE TO DECISION</p><h1>{esc(course["title"])}</h1><p>{esc(S["lead"])}</p>
  <p class="i-cta"><a class="btn gold" href="learn/">{esc(S["cta_start"])}</a><a class="btn line" href="learn/#quiz">{esc(S["cta_quiz"])}</a></p>
</div></div>
<div class="narrow i-body">
{members}<section><h2>{esc(S["h_free"])}</h2><div class="i-cards">{cards}</div></section>
<section><h2>{esc(S["h_outline"])}</h2><p>{esc(S["outline_lead"])}</p><ol class="i-chapters">{chs}</ol></section>
<section class="panel" id="waitlist"><h2>{esc(S["h_wait"])}</h2><p>{esc(S["wait_lead"])}</p>
  <div id="wl-box"><div class="field"><span>{esc(S["wait_email"])}</span><input id="wl-mail" type="email" autocomplete="email" maxlength="200" style="width:100%"></div>
  <div class="field" style="margin-top:12px"><span>{esc(S["wait_note"])}</span><input id="wl-note" type="text" maxlength="200" style="width:100%" placeholder="{esc(S["wait_note_ph"])}"></div>
  <p class="note" style="margin:10px 0 0">{S["wait_consent"]}</p>
  <p style="margin:12px 0 0"><button class="btn gold" id="wl-send" type="button">{esc(S["wait_send"])}</button></p><p id="wl-msg" role="status" style="font-size:13px;margin:10px 0 0"></p></div></section>
<section id="about"><h2>{esc(S["h_about"])}</h2>{S["about"]}</section>
<section class="panel" id="feedback"><h2>{esc(S["h_fb"])}</h2><p>{esc(S["fb_lead"])}</p>
  <div id="fb-box"><textarea id="fb-text" maxlength="480" style="width:100%;min-height:110px" aria-label="{esc(S["h_fb"])}"></textarea>
  <p style="margin:12px 0 0"><button class="btn gold" id="fb-send" type="button">{esc(S["fb_send"])}</button></p><p id="fb-msg" role="status" style="font-size:13px;margin:10px 0 0"></p></div></section>
<section id="privacy"><h2>{esc(S["h_privacy"])}</h2>{S["privacy"]}</section>
</div>
</main>
<footer class="pub-foot"><div class="in"><p class="fine">{S["foot"]}　<a href="{r}" lang="ja">日本語のサイト</a></p></div></footer>
<script>
(function(){{
  const SB = "https://zwzmcagvyjtxgtvegcxn.supabase.co", KEY = "sb_publishable_AUMFuwOpyAwijRt2yg69fQ_KbHxvdd8", M = {json.dumps({k: S[k] for k in ("wait_bad", "wait_done", "wait_fail", "fb_empty", "fb_done", "fb_fail")}, ensure_ascii=False)};
  const post = (table, body) => fetch(SB + "/rest/v1/" + table, {{method: "POST", headers: {{apikey: KEY, "Content-Type": "application/json", Prefer: "return=minimal"}}, body: JSON.stringify(body)}});
  const $ = id => document.getElementById(id);
  // 営業の最初の連絡から来た会社の人にだけ、招待の説明を出す（members_box）
  const src = new URLSearchParams(location.search).get("from") || "";
  if ($("members") && (/^mail-sales/.test(src) || location.hash === "#members")) {{ $("members").hidden = false; }}
  // 待機リスト（商品 {code}-course。人数は非公開のリポジトリが数える。できたら1回だけ知らせる）
  $("wl-send").onclick = () => {{
    const mail = $("wl-mail").value.trim(), note = $("wl-note").value.trim();
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(mail)) {{ $("wl-msg").textContent = M.wait_bad; return; }}
    $("wl-send").disabled = true;
    post("waitlist", {{product: "{code}-course", email: mail, note: note || null}})
      .then(r => {{ if (!r.ok && r.status !== 409) throw 0; $("wl-box").innerHTML = "<p style='margin:0'>" + M.wait_done + "</p>"; }})
      .catch(() => {{ $("wl-send").disabled = false; $("wl-msg").textContent = M.wait_fail; }});
  }};
  // ご意見（日本語の feedback/ と同じ受け口。page の頭に言語を付ける）
  const from = ("{code}:" + (new URLSearchParams(location.search).get("from") || "top")).slice(0, 120);
  $("fb-send").onclick = () => {{
    const t = $("fb-text").value.trim();
    if (t.length < 2) {{ $("fb-msg").textContent = M.fb_empty; return; }}
    $("fb-send").disabled = true;
    post("survey", {{kind: "fb", score: null, comment: t.slice(0, 500), page: from}})
      .then(r => {{ if (!r.ok) throw 0; $("fb-box").innerHTML = "<p style='margin:0'>" + M.fb_done + "</p>"; }})
      .catch(() => {{ $("fb-send").disabled = false; $("fb-msg").textContent = M.fb_fail; }});
  }};
}})();
</script>
</body></html>
"""
    B.write(path, head(code, f'{course["title"]} | {B.SITE_NAME}', S["desc"], r, alternates("", "")) + body)


def build_learn(B, code, S, course):
    """言語の学習画面。日本語と同じ learn/engine.js を使い、目次・章・用語集は course/<言語>/ から読む"""
    path = f"{code}/learn/index.html"
    r = "../../"
    B.write(path, f"""<!doctype html>
<html lang="{code}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{esc(course["title"])} | {B.SITE_NAME}</title>
<meta name="description" content="{esc(S["desc"])}">
<link rel="icon" href="{r}assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{r}learn/app.css">
</head>
<body data-root="{r}" data-course="{code}" data-base="course/{code}/">
<header class="bar">
  <div class="bar-in">
    <button class="tocbtn" id="tocbtn" type="button" aria-controls="nav" aria-expanded="false" hidden><span class="burger" aria-hidden="true"></span>{esc(S["toc"])}</button>
    <div class="crumb" id="crumb"></div>
    <div class="streak" id="streak" aria-label="{esc(S["streak"])}"></div>
    <a class="acct" href="{r}{code}/">{esc(S["about_short"])}</a>
  </div>
  <div class="prog" id="prog" aria-label="{esc(S["progress"])}" hidden>
    <ol class="segs" id="segs"></ol>
    <div class="pmeta"><span class="pct" id="pct">0%</span><span id="left"></span></div>
    <div class="fill" id="fill" hidden></div>
  </div>
</header>
<div class="scrim" id="scrim" hidden></div>
<div class="wrap">
  <nav class="steps" id="nav" aria-label="{esc(S["steps"])}"></nav>
  <main><div class="card" id="view"></div></main>
</div>
<footer class="foot" id="foot"></footer>
<script src="{r}assets/store.js"></script>
<script src="{r}learn/i18n/{code}.js"></script>
<script src="{r}course/{code}/course.js"></script>
<script src="{r}course/{code}/glossary.js"></script>
<script src="{r}learn/focus.js"></script>
<script src="{r}course/{code}/figdata.js"></script>
<script src="{r}learn/engine.js"></script>
</body>
</html>
""")


def build(B):
    for code in ready_langs():
        conf = json.loads((ROOT / "i18n" / f"{code}.json").read_text(encoding="utf-8"))
        S, course = conf["site"], load_course(code)
        B.write(f"learn/i18n/{code}.js", "// 自動で作る（scripts/intl.py、i18n/" + code + ".json の ui）\nwindow.I18N = " + json.dumps(conf["ui"], ensure_ascii=False) + ";\n")
        B.write(f"course/{code}/figdata.js", figdata(code))
        build_landing(B, code, S, course)
        build_learn(B, code, S, course)
