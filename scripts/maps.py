"""月ごとの地図を見る（学習用の無料ツール・試作）。lab/no2/（大気の二酸化窒素、Sentinel-5P）・lab/ocean/（海の色、Sentinel-3）
（2026-12-19 佐藤さん「さっきの検知対象のやつ全部試作して、ウェブ本番に公開して」）。

- どちらもブラウザで計算するには元のデータが大きすぎる（全球のファイル）ので、非公開のリポジトリの
  ops/maps/monthly.py（.github/workflows/maps-monthly.yml）で、日本のまわりを切り出した月ごとの PNG と、
  主な場所の月ごとの平均（index.json）を作り、assets/maps/<no2|chl>/ に置く。新しい月を足すときは、その実行の成果物をそのまま置き換える
- NO2 は KNMI / TEMIS の TROPOMI の月平均（v1.0、0.125度）。海の色は NASA OB.DAAC の Sentinel-3 OLCI の月平均のクロロフィルa（4km）
- 学習用の無料の位置づけ。有料の解析サービスとしては出さない
"""
import json
from pathlib import Path

from flood import LAB_READY, lab_menu

MAPS = {
    "no2": {
        "data": "no2",
        "title": "大気の汚れ（NO2）を月ごとに見る",
        "lead": "Sentinel-5P という大気を見る衛星が測った、二酸化窒素（NO2）の月ごとの平均を、日本のまわりの地図で見られます。車や工場、発電所から出る NO2 で、都市の広がりや、季節・社会の動きによる変化を見る練習に使えます。登録なし・無料です。",
        "desc": "Sentinel-5P（TROPOMI）の二酸化窒素（NO2）の月ごとの平均を、日本のまわりの地図とグラフで見る学習用の無料ツール。2019年から。",
        "legend": '<i class="lg-wide mp-no2"></i> 少ない 〜 多い（0〜10 ×10¹⁵ 分子/cm²。空の上から下までの量で、地面の近くの濃さとは違います）',
        "place_lead": "主な都市のまわり（約30km 四方）の、月ごとの平均です。",
        "unit": "×10¹⁵ 分子/cm²",
        "cant": [
            "地面の近くの濃さ（大気の環境基準で使う ppm）は分かりません。分かるのは、空の上から下までにある NO2 の量です",
            "雲の多い月・雪の多い所は、測れた日が少なく、値がぶれやすいです",
            "約14km 四方（地図の1マス）より細かい違い、道路1本・工場1つの違いは見分けられません",
            "冬は NO2 が空にたまりやすく（壊れにくく）、夏は少なく見えます。月どうしを比べるときは、前の年の同じ月と比べてください",
        ],
        "how": [
            "Sentinel-5P の TROPOMI という観測装置が、太陽の光のうち NO2 が吸う色の弱まり方から、毎日、地球全体の NO2 の量を測っています",
            "オランダ王立気象研究所（KNMI）が、晴れた日の値を月ごとに平均して、0.125度（約14km）のマスにした地図（TEMIS）を公開しています",
            "当社はそれを日本のまわりだけ切り出して、地図に重ねる色の画像と、都市ごとの平均の数字にしています",
        ],
        "credit": "Contains modified Copernicus Sentinel-5P data. 月平均は KNMI / TEMIS（TROPOMI monthly mean tropospheric NO2, version 1.0）。当社が日本のまわりを切り出して色を付けました。",
        "ai": "Sentinel-5P の NO2 の月ごとの平均",
        "course": ("courses/wx-basic/", "大気を見る衛星を講座で学ぶ（気象衛星の基礎講座）"),
        "default": ["tokyo", "osaka", "shiretoko"],
        # 色から値を読み戻すための決まり（非公開のリポジトリの ops/maps/monthly.py の NO2_RAMP と、値→色の式 sqrt(v/10) とそろえる）
        "ramp": [[0.0, [255, 255, 204]], [0.25, [254, 217, 118]], [0.5, [253, 141, 60]], [0.75, [227, 26, 28]], [1.0, [128, 0, 38]]],
        "scale": "sqrt10",
        "town": "ほかの町は、上の地図でその場所を押すと、約12km 四方（0.125度）の1マスの移り変わりがグラフに加わります（地図の色から読み戻した目安で、上の都市の数字より粗くなります。地図の画像は色の数を減らしてあり、濃い所はまとめて同じ色になるので、その月のいちばん濃い色の所は「約○以上」と出て、点線は頭打ちになります）。",
    },
    "ocean": {
        "data": "chl",
        "title": "海の色（植物プランクトン）を月ごとに見る",
        "lead": "Sentinel-3 という衛星が測った海の色から推定した、クロロフィルa（植物プランクトンの多さの目安）の月ごとの平均を、日本のまわりの地図で見られます。春の増え方や、湾と沖の違い、黒潮のまわりの違いを見る練習に使えます。登録なし・無料です。",
        "desc": "Sentinel-3（OLCI）の海の色から推定したクロロフィルa（植物プランクトンの目安）の月ごとの平均を、日本のまわりの地図とグラフで見る学習用の無料ツール。",
        "legend": '<i class="lg-wide mp-chl"></i> 少ない 0.03 〜 多い 30 mg/m³（目盛りは対数。色の付いていない所は、雲・陸・測れなかった所）',
        "place_lead": "主な海の、月ごとの平均です（約20km 四方）。",
        "unit": "mg/m³",
        "cant": [
            "魚の量や、漁の良し悪しは分かりません。分かるのは、海の色から推定した植物プランクトンの多さの目安です",
            "湾や河口の近くは、濁りや川の水の色で、多めに出やすいです。湾どうし・沖どうしで比べてください",
            "雲の下は見えません。梅雨や冬の日本海は、測れた日が少ない月があります",
            "水温は、このツールでは見られません。分かるのは海の色（クロロフィルa）だけです",
            "赤潮の発生を決めることはできません。約4km 四方より細かい違いは見分けられません",
        ],
        "how": [
            "Sentinel-3 の OLCI という観測装置が、海から返る光を色ごとに測っています。植物プランクトンが多いと、青が吸われて緑っぽく見えます",
            "米国航空宇宙局（NASA）の海色のデータセンター（OB.DAAC）が、色からクロロフィルaの量を推定し、月ごとに平均して約4km のマスにした地図を公開しています（NASA Earthdata のアカウントで受け取れます）",
            "当社はそれを日本のまわりだけ切り出して、地図に重ねる色の画像と、海ごとの平均の数字にしています",
        ],
        "credit": "Contains modified Copernicus Sentinel-3 data. 月平均のクロロフィルaは NASA OB.DAAC（Sentinel-3 OLCI Level-3 Mapped, CHL）。当社が日本のまわりを切り出して色を付けました。",
        "ai": "Sentinel-3 OLCI のクロロフィルa（海の色）の月ごとの平均",
        "course": ("courses/eo-basic/", "地球観測の衛星を講座で学ぶ（地球観測の基礎講座）"),
        "default": ["tokyo-bay", "sanriku", "kuroshio"],
        # monthly.py の CHL_RAMP と、値→色の式（0.03〜30 の対数）とそろえる
        "ramp": [[0.0, [49, 54, 149]], [0.2, [69, 117, 180]], [0.4, [116, 173, 209]], [0.55, [171, 221, 164]], [0.7, [254, 224, 139]], [0.85, [244, 109, 67]], [1.0, [165, 0, 38]]],
        "scale": "log",
        "town": "ほかの海は、上の地図でその場所を押すと、約4km 四方の1マスの移り変わりがグラフに加わります（地図の色から読み戻した目安で、上の海の数字より粗くなります。地図の画像は色の数を減らしてあり、その月のいちばん濃い色・薄い色の所は「約○以上」「約○以下」と出て、点線は頭打ちになります）。",
    },
}


def _page(b, key, t, root):
    idxp = root / "assets" / "maps" / t["data"] / "index.json"
    if not idxp.exists():
        return
    idx = json.loads(idxp.read_text(encoding="utf-8"))
    path = f"lab/{key}/index.html"
    r = b.rel(path)
    li = lambda xs: "".join(f"<li>{x}</li>" for x in xs)
    ks = sorted(idx["months"])
    first, last = ks[0], ks[-1]
    span = f"{int(first[:4])}年{int(first[4:])}月から{int(last[:4])}年{int(last[4:])}月まで"
    cfg = {"data": t["data"], "box": idx["box"], "months": idx["months"], "places": idx["places"], "unit": t["unit"],
           "default": t["default"], "ai": t["ai"], "sat": idx.get("sat", {}), "log": t["data"] == "chl",
           "ramp": t["ramp"], "scale": t["scale"]}
    body = b.pagehead(t["title"], t["lead"], ((r, "トップ"), (r + "lab/", "衛星データ解析"), ("", t["title"])), "学習用の無料ツール（試作）") + f"""
<div class="wrap fl-wrap">
{lab_menu(r, key)}
<div class="fl-note"><b>学習用の無料ツール（試作）です。</b>公開されている衛星データの月平均を、地図に重ねやすい形に直したものです。精度は確かめていません。結果は「目安」として受け止めてください。</div>

<section class="fl-step"><h2><span>1</span>月を選ぶ</h2>
<p class="fl-lead">{span}の月を選べます。「再生」で1か月ずつ進みます。</p>
<div class="fl-row mp-ctl"><button type="button" class="btn small line" id="mp-prev" aria-label="前の月">←</button>
<select id="mp-month" aria-label="月"></select>
<button type="button" class="btn small line" id="mp-next" aria-label="次の月">→</button>
<button type="button" class="btn small" id="mp-play" aria-pressed="false">再生</button>
<label class="in-op">濃さ <input type="range" id="mp-op" min="0.2" max="1" step="0.1" value="0.85" aria-label="重ねる画像の濃さ"></label></div>
<p class="fl-legend">{t["legend"]}</p>
<div id="mp-map" class="fl-map in-map" role="application" aria-label="月ごとの地図"></div>
</section>

<section class="fl-step"><h2><span>2</span>場所ごとの移り変わりを見る</h2>
<p class="fl-lead">{t["place_lead"]}名前を押すと、グラフに出し入れできます。{t["town"]}</p>
<div class="mp-places" id="mp-places"></div>
<div id="mp-chart"></div>
<div class="fl-row fl-acts">
  <a class="btn" id="mp-ai" href="{r}ai/">このグラフをサットAIに聞く</a>
  <a class="btn line" href="{r}{t["course"][0]}">{t["course"][1]}</a>
</div>
<div class="fl-cant"><h3>このツールでできないこと</h3><ul>{li(t["cant"])}</ul></div>
<p class="fl-credit">{t["credit"]}</p>
</section>

<details class="fl-how" open><summary>しくみ（どう作っているか）</summary>
<ol>{li(t["how"])}</ol>
<p>このページは、当社のサーバーに何も送りません。背景の地図は国土地理院の地理院タイルを読み込みます。</p>
</details>
</div>
<noscript><p class="wrap">このツールは JavaScript を使います。</p></noscript>
<script>window.MAPS = {json.dumps(cfg, ensure_ascii=False)};</script>"""
    extra = (f'<link rel="stylesheet" href="{r}assets/vendor/leaflet-1.9.4/leaflet.css">\n'
             f'<link rel="stylesheet" href="{r}assets/flood.css">\n'
             + ("" if LAB_READY[key] else '<meta name="robots" content="noindex">\n'))
    b.pub_page(path, t["title"] + "（学習用の無料ツール）", t["desc"], body, "lab/", extra_head=extra, page="lab",
               scripts=("assets/vendor/leaflet-1.9.4/leaflet.js", "assets/maps.js"))


def build(b):
    root = Path(__file__).resolve().parent.parent
    for key, t in MAPS.items():
        _page(b, key, t, root)
