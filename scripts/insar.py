"""地面の動きを調べる（InSAR。学習用の無料ツール・試作）。lab/insar/
（2026-12-19 佐藤さん「InSARができると嬉しい」「全部試作して、ウェブ本番に公開して」）。

- InSAR はブラウザの中では計算できない（SLC の画像が1枚で数GB、位相の計算と位相の積み上げが要る）ので、
  当社が ASF HyP3（NASA の Earthdata のアカウント、無料の枠）で作った例を地図に重ねて見せる形にした
- 作り方は非公開のリポジトリの ops/insar/hyp3_example.py と .github/workflows/insar-example.yml。
  できた PNG と meta.json を assets/insar/<例の名前>/ に置く（色の数を減らして軽くしたもの）
- 学習用の無料の位置づけ。有料の解析サービスとしては出さない（scripts/flood.py と同じ）
- 例は 2024年の能登半島地震（下り軌道 17 と 119）。北側の大きく隆起した所は干渉性が落ちて値が出ないか、当てにならない
"""
import json
from pathlib import Path

from flood import LAB_READY, cases_html, lab_menu

# 例。順に表示。meta.json の title・bounds・layers を使う
EXAMPLES = [
    ("noto2024-p17", "下り軌道 17（2023年12月30日と2024年1月11日）",
     "震源に近い珠洲市・能登町のあたりまで、縞がよく出ています。2枚の撮影のあいだに、元日の地震が入っています。"),
    ("noto2024-p119", "下り軌道 119（2023年12月25日と2024年1月6日）",
     "少し西から撮った組です。輪島市の北側など、大きく動いた所は縞が乱れて、値が出ていません。0にそろえる南の陸が写っていないので、変位の0は目安です。"),
]

TITLE = "地面の動きを調べる（InSAR）"
LEAD = ("レーダー衛星が同じ場所を2回撮った画像の「ずれ」から、地震で地面がどれだけ動いたかを見ます。"
        "いまは、当社が作った2024年の能登半島地震の例を地図で見られます。登録なし・無料です。")
DESC = ("Sentinel-1 の2回の観測の差（干渉SAR、InSAR）から、2024年の能登半島地震で地面がどれだけ動いたかを地図で見る学習用の無料ツールです。"
        "干渉縞と、衛星の視線の方向の変位を切り替えて見られます。")
CANT = [
    "見られるのは、当社が作った例だけです。好きな場所と日付で計算することは、まだできません（1回の計算に数GBの画像と数十分の処理が要り、ブラウザの中ではできないため）",
    "分かるのは、衛星の視線の方向（斜め上から見た向き）の動きだけです。真上・横の動きに分けるには、別の向きから撮った組を合わせる必要があります",
    "大きく動いた所（能登半島の北側の、数m 隆起した海岸など）や、山の木々・畑は、2回の画像が似なくなり（干渉性が落ちる）、値が出ないか当てになりません",
    "Sentinel-1 は12日おき（この時期）の撮影なので、そのあいだの雪・雨・植物の変化も「ずれ」に混ざります。数cm の違いは、ほかの資料と合わせて受け止めてください",
    "家1軒・道路1本の被害は見分けられません。画素はおよそ80m四方です",
]
HOW = [
    "レーダー衛星 Sentinel-1 は、電波を斜めに出して、跳ね返りの強さと「波の位置（位相）」を記録します",
    "同じ軌道から撮った2回の画像の位相の差を取ると、そのあいだに地面が衛星に近づいたか・遠ざかったかが、色の縞（干渉縞）になって出ます。色が1周するごとに、視線の方向で約2.8cm（電波の波長の半分）動いています",
    "縞を数えて積み上げる（アンラップ）と、視線の方向の変位（cm）の地図になります。赤は衛星に近づいた（多くは持ち上がった）所、青は遠ざかった（多くは沈んだ・西へ動いた）所です",
    "計算は、米国アラスカ衛星施設（ASF）の HyP3 という無料の処理の仕組み（NASA の Earthdata のアカウントで使えます）で行い、できた結果を地図に重ねやすい形に直して載せています",
]
CREDIT = ("Contains modified Copernicus Sentinel data 2023-2024, processed by ESA. "
          "干渉の処理は ASF DAAC HyP3 2024（Hogenson ほか）で行い、当社が地図に重ねる形に直しました。")


def build(b):
    path = "lab/insar/index.html"
    r = b.rel(path)
    root = Path(__file__).resolve().parent.parent
    exs = []
    for name, label, note in EXAMPLES:
        m = json.loads((root / "assets" / "insar" / name / "meta.json").read_text(encoding="utf-8"))
        d = m["layers"]["disp"]
        exs.append({"name": name, "label": label, "note": note, "bounds": m["bounds"],
                    "min": d["min"], "max": d["max"], "valid": d["valid"], "ref": bool(d.get("ref_shift"))})
    li = lambda xs: "".join(f"<li>{x}</li>" for x in xs)
    pick = "".join(
        f'<label class="in-ex"><input type="radio" name="in-ex" value="{i}"{" checked" if i == 0 else ""}>'
        f'<b>{b.esc(e["label"])}</b><span>{b.esc(e["note"])}</span></label>' for i, e in enumerate(exs))
    body = b.pagehead(TITLE, LEAD, ((r, "トップ"), (r + "lab/", "衛星データ解析"), ("", TITLE)), "学習用の無料ツール（試作）") + f"""
<div class="wrap fl-wrap">
{lab_menu(r, "insar")}
<div class="fl-note"><b>学習用の無料ツール（試作）です。</b>無料で公開されている衛星データを、公開されている決まった手順で処理した例です。精度は確かめていません。結果は「目安」として受け止め、判断に使うときは国土地理院などの公表を確かめてください。</div>

<section class="fl-step"><h2><span>1</span>例を選ぶ</h2>
<p class="fl-lead">2024年1月1日の能登半島地震の前と後に、同じ軌道から撮った2回の画像の組です。</p>
<div class="in-exs" role="radiogroup" aria-label="例">{pick}</div>
</section>

<section class="fl-step"><h2><span>2</span>地図で見る</h2>
<div class="fl-layers" role="radiogroup" aria-label="地図に重ねるもの">
<label><input type="radio" name="in-ly" value="phase" checked> 干渉縞</label>
<label><input type="radio" name="in-ly" value="disp"> 視線の方向の変位（cm）</label>
<label><input type="radio" name="in-ly" value="none"> 地図だけ</label>
<label class="in-op">濃さ <input type="range" id="in-op" min="0.2" max="1" step="0.1" value="0.8" aria-label="重ねる画像の濃さ"></label>
</div>
<p class="fl-legend" id="in-legend"></p>
<div id="in-map" class="fl-map in-map" role="application" aria-label="InSAR の結果の地図"></div>
<p class="fl-lead" id="in-stat" aria-live="polite"></p>
<div class="fl-row fl-acts">
  <a class="btn" id="in-ai" href="{r}ai/">この結果をサットAIに聞く</a>
  <a class="btn line" href="{r}courses/analysis/">レーダーの画像の扱い方を講座で学ぶ（解析エンジニア講座 超入門）</a>
</div>
<div class="fl-cant"><h3>このツールでできないこと</h3><ul>{li(CANT)}</ul></div>
<p class="fl-credit">{CREDIT}</p>
</section>

<details class="fl-how" open><summary>しくみ（干渉SAR の読み方）</summary>
<ol>{li(HOW)}</ol>
<p>このページは、当社のサーバーに何も送りません。背景の地図は国土地理院の地理院タイルを読み込みます。</p>
</details>
{cases_html(b, r, "insar")}
</div>
<noscript><p class="wrap">このツールは JavaScript を使います。</p></noscript>
<script>window.INSAR = {json.dumps({"examples": exs}, ensure_ascii=False)};</script>"""
    extra = (f'<link rel="stylesheet" href="{r}assets/vendor/leaflet-1.9.4/leaflet.css">\n'
             f'<link rel="stylesheet" href="{r}assets/flood.css">\n'
             + ("" if LAB_READY["insar"] else '<meta name="robots" content="noindex">\n'))
    b.pub_page(path, TITLE + "　能登半島地震の地面の動き（学習用の無料ツール）", DESC, body, "lab/", extra_head=extra, page="lab",
               scripts=("assets/vendor/leaflet-1.9.4/leaflet.js", "assets/insar.js"))
