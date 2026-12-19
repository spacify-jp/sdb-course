"""新しい建物・造成地を調べる（学習用の無料ツール・試作）。lab/buildings/（2026-12-18 佐藤さんの依頼「新規建物も入れれる？」）。

地図で範囲を囲み、2つの年を選ぶと、それぞれの年の Sentinel-2（光学）の画像を季節ごとに集め、
「前の年には一度は緑だった（草地・畑・林）のに、後の年は一年中緑にならない」画素を、建物・造成地などの変化の候補として出す。
- 計算はすべて見る人のブラウザの中（assets/buildings.js）。データは Microsoft Planetary Computer の sentinel-2-l2a（アカウント不要）。
  データ API の bbox の切り出し（.npy）で B04・B08・SCL を受け取り、SCL で雲・影を除いて、年ごとに NDVI の最大を取る
- 決まりは、前の年の NDVI の最大 > 0.5、後の年の NDVI の最大 < 0.25（晴れた画像が2枚以上）、つながった塊が選んだ大きさ以上
- 10m の画素なので、家1軒は見分けられない。耕しただけの畑・工事中の裸地・太陽光発電所も候補に入る。ページには「候補」と書く
- 学習用の無料の位置づけ。有料の解析サービスとしては出さない（scripts/flood.py と同じ）。試作のあいだは noindex
"""
from flood import BUILDINGS_READY as READY, cases_html, lab_menu

EXAMPLE = {"name": "熊本県菊陽町のあたり（2020年と2024年）", "bbox": [130.77, 32.86, 130.84, 32.91], "y0": 2020, "y1": 2024}


def build(b):
    path = "lab/buildings/index.html"
    r = b.rel(path)
    lead = "地図で範囲を囲み、2つの年を選ぶと、光学衛星の画像を比べて、草地や畑・林が建物や造成地に変わった場所の候補を出します。登録なし・無料の学習用のツールです。"
    body = b.pagehead("新しい建物・造成地を調べる", lead, ((r, "トップ"), (r + "lab/", "衛星データ解析"), ("", "新しい建物・造成地を調べる")), "学習用の無料ツール（試作）") + f"""
<div class="wrap fl-wrap">
{lab_menu(r, "buildings")}
<div class="fl-note"><b>学習用の無料ツール（試作）です。</b>無料で公開されている衛星データ（Sentinel-2）を、公開されている決まった手順で解析します。出すのは変化の<b>候補</b>で、建物かどうかは確かめていません。精度も確かめていません。</div>

<section class="fl-step"><h2><span>1</span>調べる範囲を囲む</h2>
<p class="fl-lead">「地図を開く」を押し、「範囲を描く」のあと、地図の上で四角の2つの角を順に押します。広さは 1〜100 km² まで（市町村の一部くらい）です。</p>
<div class="fl-row"><button type="button" class="btn line" id="fl-open">地図を開く</button>
<button type="button" class="btn line" id="fl-example">例を入れる（{b.esc(EXAMPLE["name"])}）</button></div>
<div class="fl-map-wrap" id="fl-map-wrap" hidden>
  <div class="fl-row"><button type="button" class="btn small" id="fl-draw" aria-pressed="false">範囲を描く</button><span class="fl-tip" id="fl-tip"></span></div>
  <div id="fl-map" class="fl-map" role="application" aria-label="範囲を描く地図"></div>
</div>
<p class="fl-aoi" id="fl-aoi" aria-live="polite">まだ範囲がありません。</p>
</section>

<section class="fl-step"><h2><span>2</span>比べる年を選ぶ</h2>
<p class="fl-lead">前の年と後の年を選びます。1年を通した画像を使うので、季節で畑の色が変わっても、建物と取り違えにくくなります。</p>
<div class="fl-row"><label for="bd-y0" class="fl-lab">前の年</label><select id="bd-y0"></select>
<label for="bd-y1" class="fl-lab">後の年</label><select id="bd-y1"></select></div>
<div class="fl-row"><label for="bd-min" class="fl-lab">いちばん小さい大きさ</label><select id="bd-min">
<option value="0.3">0.3 ha（30m×100mくらい）</option><option value="1" selected>1 ha（100m四方くらい）</option><option value="3">3 ha</option></select></div>
<p class="fl-err" id="bd-yerr" hidden>後の年は、前の年より後にしてください。</p>
</section>

<section class="fl-step"><h2><span>3</span>解析する</h2>
<div class="fl-row"><button type="button" class="btn gold big" id="fl-run" disabled>変化の候補を探す</button></div>
<p class="fl-lead">画像を十数枚受け取るので、少し時間がかかることがあります。</p>
<ol class="fl-log" id="fl-log" aria-live="polite"></ol>
<p class="fl-err" id="fl-err" role="alert" hidden></p>
</section>

<section class="fl-result" id="fl-result" hidden>
<h2>結果</h2>
<div class="fl-layers" role="group" aria-label="地図に重ねるもの">
  <label><input type="radio" name="fl-layer" value="new" checked> 変化の候補</label>
  <label><input type="radio" name="fl-layer" value="after"> 後の年の緑の濃さ</label>
  <label><input type="radio" name="fl-layer" value="before"> 前の年の緑の濃さ</label>
  <label><input type="radio" name="fl-layer" value="none"> 地図だけ</label>
</div>
<p class="fl-legend"><i class="lg-n"></i>前の年は緑があり、後の年は一年中緑にならなかった所（建物・造成地などの候補）。緑の濃さは、白いほど植物が多い</p>
<div class="fl-report" id="fl-report"></div>
<h3 class="fl-h3">大きい順の候補</h3>
<ol class="fl-list" id="bd-list"></ol>
<div class="fl-row fl-acts">
  <a class="btn" id="fl-ai" href="{r}ai/">この結果をサットAIに聞く</a>
  <button type="button" class="btn line" id="fl-png">結果の画像を保存</button>
  <a class="btn line" href="{r}learn/analysis/#ch01">しくみを講座で学ぶ（解析エンジニア講座 第1回は無料）</a>
</div>
<div class="fl-cant"><h3>このツールでできないこと</h3><ul>
<li>家1軒くらいの新築は見分けられません。画素が10m四方で、1ha（100m四方）より小さい塊は初めから外しています</li>
<li>建物と、造成地・工事中の裸地・駐車場・太陽光発電所・耕したままの畑は見分けません。どれも「一年中緑にならない」ためです</li>
<li>前の年にすでに裸地や建物だった所は、そのあと建物が建っても出ません</li>
<li>雲の多い地域や年は、晴れた画像が足りず、出ないことや取り違えが増えることがあります</li>
<li>建物かどうか、いつ建ったかは、地図や現地、自治体の資料で確かめてください</li>
</ul></div>
<p class="fl-credit">Contains modified Copernicus Sentinel data <span id="fl-year"></span>. Sentinel-2 L2A は Microsoft Planetary Computer から読み込み、このブラウザの中で計算しています。</p>
</section>

<details class="fl-how"><summary>しくみ（どう計算しているか）</summary>
<ol>
<li>選んだ年ごとに、Microsoft Planetary Computer で Sentinel-2 の画像を探し、2か月ごとにいちばん雲の少ない日を1つずつ（1年で最大6日）選びます</li>
<li>範囲だけを切り出して、赤（B04）と近赤外（B08）と、雲や影の判定（SCL）を受け取ります。雲・影・データのない画素は使いません</li>
<li>画素ごとに植物の多さを表す NDVI（近赤外−赤）÷（近赤外＋赤）を計算し、その年でいちばん大きい値を取ります。畑は季節によって土が見えても、一年のどこかで緑になるので大きい値になります</li>
<li>前の年の最大が 0.5 より大きく、後の年の最大が 0.25 より小さい画素を「変化の候補」にし、つながった塊が選んだ大きさより小さいものを外します</li>
</ol>
<p>計算はすべてこのブラウザの中で行い、当社のサーバーには何も送りません。描いた範囲と年は、画像を探して受け取るために Microsoft Planetary Computer に送られます（<a href="{r}privacy/#pc">プライバシーポリシー</a>）。</p>
</details>
{cases_html(b, r, "buildings")}
</div>
<noscript><p class="wrap">このツールは JavaScript を使います。</p></noscript>
<script>window.BUILDINGS = {{"example": {{"bbox": {EXAMPLE["bbox"]}, "y0": {EXAMPLE["y0"]}, "y1": {EXAMPLE["y1"]}}}}};</script>"""
    extra = (f'<link rel="stylesheet" href="{r}assets/vendor/leaflet-1.9.4/leaflet.css">\n'
             f'<link rel="stylesheet" href="{r}assets/flood.css">\n'
             + ("" if READY else '<meta name="robots" content="noindex">\n'))
    b.pub_page(path, "新しい建物・造成地を調べる（学習用の無料ツール）　光学衛星 Sentinel-2 の2年比較",
               "地図で範囲を囲み、2つの年を選ぶと、Sentinel-2 の画像を1年分ずつ比べて、草地・畑・林が建物や造成地に変わった場所の候補を出します。登録なし・無料。",
               body, "lab/", extra_head=extra, page="buildings", scripts=("assets/vendor/leaflet-1.9.4/leaflet.js", "assets/buildings.js"))
