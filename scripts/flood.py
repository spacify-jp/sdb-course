"""浸水域を調べる（学習用の無料ツール）。lab/flood/（2026-12-18 佐藤さんの依頼「まず、浸水域解析だけで実装して」）。

地図で範囲を囲み、災害の日を入れると、その前後の Sentinel-1（レーダー）の画像を比べて、新しく水に覆われた範囲を推定する。
- 計算はすべて見る人のブラウザの中（assets/flood.js）。当社のサーバーも鍵も使わない。費用は0円
- データは Microsoft Planetary Computer の sentinel-1-rtc（アカウント不要）。STAC で画像を探し、
  データ API の bbox の切り出し（.npy）で範囲だけを受け取る。やり方は解析エンジニア講座 超入門の第5回と同じ
  （5×5のメディアンでならし、後で水・前は水でない画素を数える。しきい値の初期値は −16 dB）
- 学習用の無料ツール。佐藤さんは衛星解析の事業者に勤めているので、有料の解析サービスとしては出さない。
  お金を取る形にする前に、必ず佐藤さんに確かめる
- 2026-12-18 佐藤さん「実装していい。ウェブサイトに。」で正式に公開（READY = True。検索に出し、学ぶのメニューの観測に載せる）。
  新しい建物・造成地（scripts/buildings.py）は試作のまま（BUILDINGS_READY）
- 結果の説明はページの中で決まった文で出し、「サットAIに聞く」で ai/?q= に結果を渡して読み方を聞ける
"""

import json
from datetime import datetime, timedelta
from pathlib import Path

READY = True   # 浸水域。False にすると noindex・メニューから外れる
BUILDINGS_READY = True   # 新しい建物・造成地。2026-12-19 佐藤さん「全部試作して、ウェブ本番に公開して」で公開（False で noindex・切り替えから外す）

MENU = [("flood", "lab/flood/", "浸水域"), ("buildings", "lab/buildings/", "新しい建物・造成地"),
        ("veg", "lab/veg/", "植物の育ち（NDVI）"), ("burn", "lab/burn/", "焼け跡・伐採"), ("water", "lab/water/", "水域と雪"), ("ash", "lab/ash/", "火山の降灰域"), ("rice", "lab/rice/", "田植えと稲の育ち"),
        ("landcover", "lab/landcover/", "土地の使われ方"), ("no2", "lab/no2/", "大気の汚れ（NO2）"), ("ocean", "lab/ocean/", "海の色（植物プランクトン）"), ("insar", "lab/insar/", "地面の動き（InSAR）")]
# 試作（False）のページは noindex で、公開のページの切り替えにも出さない。植物・焼け跡・水域と雪・土地の使われ方は scripts/lab.py（2026-12-19）
LAB_READY = {"insar": True, "flood": READY, "buildings": BUILDINGS_READY, "veg": True, "burn": True, "water": True, "ash": True, "rice": True, "landcover": True, "no2": True, "ocean": True}
# 月ごとの地図は、画像（assets/maps/<no2|chl>/index.json）があるときだけ出す
from pathlib import Path as _P
for _k, _d in (("no2", "no2"), ("ocean", "chl")):
    if not (_P(__file__).resolve().parent.parent / "assets" / "maps" / _d / "index.json").exists():
        LAB_READY[_k] = False


# ツールと同じ使い道の、現場の活用事例（2026-12-19 成長の打ち手）。ツールで試した人が「仕事ではどう使われているか」を
# 読めるように、ツールの下に出す。記事の場所（articles/cases/<slug>/）だけを書き、題名と日付は記事から取る（build.py の ALL_ARTS）。
# 手順（衛星・見方）がツールに近い記事だけを選ぶ（別の衛星・見方の記事を並べると、ツールでできると読まれるため）。記事が無ければ出さない。水域と雪・降灰域・月ごとの地図は、手順の近い事例がまだ無いので出さない
CASES = {
    "flood": ["flood-analysis-service", "flood-depth-roads", "portfolio-flood-loss-estimate"],
    "buildings": ["embankment-change-screening-saga", "city-planning-landuse-survey"],
    "veg": ["oak-wilt-ndvi-screening", "wheat-harvest-order-ndvi", "yukyu-nochi-screening"],
    "burn": ["mudan-bassai-check", "gfw-integrated-forest-alerts"],
    "rice": ["nakaboshi-flooding-check", "sakutsuke-check"],
    "landcover": ["landcover-natural-capital", "city-planning-landuse-survey"],
    "insar": ["liquefaction-sar-coherence-noto", "road-slope-insar-screening", "subsidence-wide-area"],
}


def cases_html(b, r, key):
    """ツールの下の「この使い道の、現場の事例」。記事の取り込み元が無いときや、記事が無いときは空"""
    arts = {a["url"]: a for a in getattr(b, "ALL_ARTS", []) if a.get("kind") == "cases"}
    hit = [arts[u] for u in (f"articles/cases/{s}/" for s in CASES.get(key, [])) if u in arts]
    if not hit:
        return ""
    items = "".join(f'<li><a href="{r}{a["url"]}">{b.esc(a["title"].replace("：", "　"))}</a></li>' for a in hit)
    return (f'<section class="fl-cases"><h2>この使い道の、現場の事例</h2>'
            f'<p class="fl-lead">試した手順に近いことが、仕事の場面でどう使われ、どこまで試されているか。国・自治体・会社・研究機関などの公表をもとに、本格運用・実証・研究のどの段階かと、分かっている限界を出典つきでまとめた記事です（無料）。</p>'
            f'<ul>{items}</ul></section>')


def lab_menu(r, on):
    """解析ツールのメニューの切り替え（lab/ の各ページの上に出す）。試作のページは、そのページの上でだけ出す"""
    ready = LAB_READY
    items = [m for m in MENU if ready[m[0]] or m[0] == on or not ready[on]]
    if len(items) < 2:
        return ""
    return '<nav class="fl-menu" aria-label="解析のメニュー">' + "".join(
        f'<a href="{r}{u}"' + (' class="on" aria-current="page"' if k == on else "") + f'>{t}</a>' for k, u, t in items) + "</nav>"


EXAMPLE = {"name": "2019年 台風19号の阿武隈川（宮城県角田市のあたり）", "bbox": [140.74, 37.92, 140.88, 38.02], "date": "2019-10-12"}


def _jst(t):
    """撮影の日時（UTC）を、日本時間の日付（ツールの画面の表示とそろえる）に"""
    if not t:
        return ""
    return (datetime.fromisoformat(t.replace("Z", "+00:00")) + timedelta(hours=9)).strftime("%Y-%m-%d")


def events(root):
    """過去の水害の一覧。結果を確かめた例（data/flood-events.json。checked）を先に、
    データベースから足したもの（data/flood-events-db.json。scripts/flood_events_db.py。前後の組 pair の有無で「解析できる」の札）を後に"""
    root = Path(root)
    f = root / "data" / "flood-events.json"
    out = [dict(e, checked=True, ok=True) for e in (json.loads(f.read_text(encoding="utf-8"))["events"] if f.exists() else [])]
    seen = {e["id"] for e in out}
    f = root / "data" / "flood-events-db.json"
    for e in (json.loads(f.read_text(encoding="utf-8"))["events"] if f.exists() else []):
        if e["id"] in seen:
            continue
        p = e.get("pair") or {}
        out.append({k: e[k] for k in ("id", "region", "name", "place", "date", "bbox", "see", "src", "link", "orbit") if k in e}
                   | {"checked": False, "ok": bool(p), "pre": _jst(p.get("pre")), "post": _jst(p.get("post"))})
    return out


def build(b):
    path = "lab/flood/index.html"
    r = b.rel(path)
    lead = "地図で範囲を囲み、大雨や台風の日を入れると、その前後のレーダー衛星の画像を比べて、新しく水に覆われた範囲を推定します。登録なし・無料の学習用のツールです。"
    body = b.pagehead("浸水域を調べる", lead, ((r, "トップ"), (r + "lab/", "衛星データ解析"), ("", "浸水域を調べる")), "学習用の無料ツール") + f"""
<div class="wrap fl-wrap">
{lab_menu(r, "flood")}
<div class="fl-note"><b>学習用の無料ツールです。</b>無料で公開されている衛星データ（Sentinel-1）を、公開されている決まった手順で解析します。結果は推定で、精度は確かめていません。<b>避難や救助の判断には使わないでください。</b>災害のときは、自治体と気象庁の情報に従ってください。</div>

<section class="fl-step" id="fl-s1"><h2><span>1</span>調べる範囲を囲む</h2>
<p class="fl-lead">「地図を開く」を押し、「範囲を描く」のあと、地図の上で四角の2つの角を順に押します。広さは 1〜200 km² まで（市町村の一部くらい）です。過去の災害を調べるときは、次の2で選ぶと範囲も入ります。</p>
<div class="fl-row"><button type="button" class="btn line" id="fl-open">地図を開く</button>
<button type="button" class="btn line" id="fl-example">例を入れる（{b.esc(EXAMPLE["name"])}）</button></div>
<div class="fl-map-wrap" id="fl-map-wrap" hidden>
  <div class="fl-row"><button type="button" class="btn small" id="fl-draw" aria-pressed="false">範囲を描く</button><span class="fl-tip" id="fl-tip"></span></div>
  <div id="fl-map" class="fl-map" role="application" aria-label="範囲を描く地図"></div>
</div>
<p class="fl-aoi" id="fl-aoi" aria-live="polite">まだ範囲がありません。</p>
<p class="fl-maphere" id="fl-maphere" hidden>地図は下の「結果」の欄に移しました。<a href="#fl-result">結果の地図へ</a></p>
</section>

<section class="fl-step" id="fl-s2"><h2><span>2</span>災害を選ぶか、日を入れる</h2>
<p class="fl-lead">過去の水害から選ぶと、範囲と日付が入ります。言葉（川・県・年・台風など）で探せます。自分で囲んだ範囲を調べるときは、下の「災害の日」に、川があふれた日か、大雨・台風がいちばん強かった日を入れます。この日より前の画像と、この日から12日のうちの画像を比べます。</p>
<div class="fl-ev">
  <div class="fl-row"><label for="fl-q" class="fl-lab">災害を探す</label><input type="search" id="fl-q" placeholder="例　台風19号、千曲川、2020、海外" autocomplete="off">
  <span class="fl-evtabs" role="group" aria-label="地域"><button type="button" class="on" data-r="">すべて</button><button type="button" data-r="日本">日本</button><button type="button" data-r="海外">海外</button></span></div>
  <p class="fl-evopt"><label><input type="checkbox" id="fl-okonly" checked> 解析できるものだけ（前後の Sentinel-1 の画像があるもの）</label><span id="fl-evcount"></span></p>
  <ul class="fl-evlist" id="fl-evlist"></ul>
  <p class="fl-evsrc">「確かめた例」は当社で解析して結果を確かめた水害です。「未確認」は、海外は <a href="https://rapidmapping.emergency.copernicus.eu/" target="_blank" rel="noopener">Copernicus EMS</a>（EU の緊急の地図づくり）、日本は国土地理院が浸水推定図を出した水害から自動で載せたもので、前後の画像があるかだけを確かめています。</p>
</div>
<div class="fl-row"><label for="fl-date" class="fl-lab">災害の日</label><input type="date" id="fl-date" min="2015-01-01"><span class="fl-picked" id="fl-picked"></span></div>
</section>

<section class="fl-step" id="fl-s3"><h2><span>3</span>解析する</h2>
<div class="fl-row"><button type="button" class="btn gold big" id="fl-run" disabled>浸水域を解析する</button></div>
<ol class="fl-log" id="fl-log" aria-live="polite"></ol>
<p class="fl-err" id="fl-err" role="alert" hidden></p>
</section>

<section class="fl-result" id="fl-result" hidden>
<h2>結果</h2>
<div class="fl-pick" id="fl-pick"></div>
<div class="fl-layers" role="group" aria-label="地図に重ねるもの">
  <label><input type="radio" name="fl-layer" value="flood" checked> 浸水の推定</label>
  <label><input type="radio" name="fl-layer" value="after"> 後の画像</label>
  <label><input type="radio" name="fl-layer" value="before"> 前の画像</label>
  <label><input type="radio" name="fl-layer" value="none"> 地図だけ</label>
</div>
<p class="fl-legend"><i class="lg-f"></i>新しく水に覆われたと推定した所（水色）　<i class="lg-w"></i>前から水だった所（川・池など。数えない）</p>
<div id="fl-rmap"></div>
<div class="fl-report" id="fl-report"></div>
<div class="fl-th">
  <h3>しきい値を変えてみる</h3>
  <p class="fl-lead">レーダーの画像では、水面は暗く写ります。どの暗さから下を「水」とするか（しきい値）で、面積は大きく変わります。青は前、金は後の画像の明るさの分布です。後の画像で、暗い側にできた山が水面です。</p>
  <canvas id="fl-hist" width="640" height="220" aria-label="前と後の明るさの分布"></canvas>
  <div class="fl-row"><label for="fl-th" class="fl-lab">しきい値</label><input type="range" id="fl-th" min="-22" max="-12" step="0.5" value="-16"><output id="fl-th-v">−16 dB</output></div>
  <table class="fl-sens" id="fl-sens"></table>
</div>
<div class="fl-row fl-acts">
  <a class="btn" id="fl-ai" href="{r}ai/">この結果をサットAIに聞く</a>
  <button type="button" class="btn line" id="fl-png">結果の画像を保存</button>
  <a class="btn line" href="{r}learn/analysis/#ch05">しくみを講座で学ぶ（解析エンジニア講座 第5回）</a>
</div>
<div class="fl-cant"><h3>このツールでできないこと</h3><ul>
<li>街なかの浸水は見落としやすい。建物の壁と水面のあいだで電波が跳ね返り、明るく写るためです</li>
<li>稲や木の下の水は見えにくい。電波が葉や茎に当たって返るためです</li>
<li>風で水面が波立つと明るく写り、見落とします。逆に、乾いた砂地・舗装・山の陰は暗く写り、水と取り違えることがあります</li>
<li>撮影は数日おきなので、水がいちばん広がった時刻とは限りません。撮るまでに引いた水は写りません</li>
<li>前の画像のときにすでに水があった所（大雨の続いた日など）は、新しい浸水として数えません</li>
<li>結果は推定です。実際の浸水の範囲は、国土地理院の浸水推定図や自治体の発表で確かめてください</li>
</ul></div>
<p class="fl-credit">Contains modified Copernicus Sentinel data <span id="fl-year"></span>. Sentinel-1 RTC は Microsoft Planetary Computer から読み込み、このブラウザの中で計算しています。</p>
</section>

<details class="fl-how"><summary>しくみ（どう計算しているか）</summary>
<ol>
<li>描いた範囲と日付から、Microsoft Planetary Computer で Sentinel-1 の画像（地形の影響を補正した RTC）を探します。後の画像は災害の日から12日のうちでいちばん早いもの、前の画像は同じ軌道で災害の日より前のいちばん新しいものです。同じ軌道どうしを比べるのは、衛星から見る向きをそろえるためです</li>
<li>範囲だけを切り出して受け取り、VV（縦に出して縦で受ける電波）の強さを dB（デシベル）に直します</li>
<li>画素ごとの細かいざらつき（スペックル）を、まわり5×5画素の真ん中の値（メディアン）でならします</li>
<li>後の画像でしきい値より暗く、前の画像では暗くない画素を「新しく水に覆われた」とし、画素の面積を足します</li>
</ol>
<p>計算はすべてこのブラウザの中で行い、当社のサーバーには何も送りません。描いた範囲と日付は、画像を探して受け取るために Microsoft Planetary Computer に送られます（<a href="{r}privacy/#external">プライバシーポリシー</a>）。</p>
</details>
{cases_html(b, r, "flood")}
</div>
<noscript><p class="wrap">このツールは JavaScript を使います。</p></noscript>
<script>window.FLOOD = {json.dumps({"example": {"bbox": EXAMPLE["bbox"], "date": EXAMPLE["date"]}, "events": events(b.ROOT)}, ensure_ascii=False)};</script>"""
    extra = (f'<link rel="stylesheet" href="{r}assets/vendor/leaflet-1.9.4/leaflet.css">\n'
             f'<link rel="stylesheet" href="{r}assets/flood.css">\n'
             + ("" if READY else '<meta name="robots" content="noindex">\n'))
    b.pub_page(path, "浸水域を調べる（学習用の無料ツール）　レーダー衛星 Sentinel-1 の前後比較",
               "地図で範囲を囲み、大雨や台風の日を入れると、Sentinel-1 のレーダー画像の前後を比べて、新しく水に覆われた範囲を推定します。登録なし・無料。しきい値を変えて、面積の変わり方も確かめられます。",
               body, "lab/", extra_head=extra, page="flood", scripts=("assets/vendor/leaflet-1.9.4/leaflet.js", "assets/flood.js"))
