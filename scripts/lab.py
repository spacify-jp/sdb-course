"""植物の育ち・焼け跡と伐採・水域と雪・火山の降灰域・土地の使われ方を調べる（学習用の無料ツール・試作）。lab/veg/・lab/burn/・lab/water/・lab/ash/・lab/landcover/
（2026-12-19 佐藤さんの依頼「上記も解析できるようにできますか？」のうち、ブラウザの中だけで計算できる4つ）。

- 計算はすべて見る人のブラウザの中（assets/lab.js。道具ごとの計算の決まりもそこ）。データは Microsoft Planetary Computer（アカウント不要）
  - 植物・焼け跡・水域と雪・降灰域（2026-12-19 佐藤さん「1を実装しようか」）は Sentinel-2 L2A（sentinel-2-l2a）。選んだ月の雲の少ない日を3日まで重ね、SCL で雲・影を除く
  - 土地の使われ方は Impact Observatory・Esri の年ごとの土地被覆の地図（io-lulc-annual-v02、10m、CC BY 4.0）
- 学習用の無料の位置づけ。有料の解析サービスとしては出さない（scripts/flood.py と同じ）。試作のあいだは noindex（flood.py の LAB_READY）
- 船・油の流出は作らない（2026-12-19 佐藤さん「解析しない」。勤め先の解析サービスと重なりやすいため）
"""
import json

from flood import LAB_READY, cases_html, lab_menu

S2_CREDIT = "Contains modified Copernicus Sentinel data {y}. Sentinel-2 L2A は Microsoft Planetary Computer から読み込み、このブラウザの中で計算しています。"
LC_CREDIT = "土地被覆の地図は Impact Observatory, Microsoft, Esri（10m Annual Land Use Land Cover, CC BY 4.0）。Microsoft Planetary Computer から読み込み、このブラウザの中で数えています。"

TOOLS = {
    "veg": {
        "title": "植物の育ちを調べる（NDVI）",
        "eyebrow": "学習用の無料ツール（試作）",
        "lead": "地図で範囲を囲み、2つの時期を選ぶと、光学衛星の画像から植物の多さ（NDVI）を計算して比べます。畑の育ち具合、耕作されていない畑、季節の変化を見る練習に使えます。登録なし・無料です。",
        "desc": "地図で範囲を囲み、2つの時期を選ぶと、Sentinel-2 の画像から NDVI（植物の多さ）を計算して比べます。畑の育ち・耕作放棄地の見方の練習に。登録なし・無料。",
        "example": {"name": "北海道 十勝のあたり（2024年5月と8月）", "bbox": [143.05, 42.85, 143.17, 42.93], "p0": [2024, 5], "p1": [2024, 8]},
        "run": "NDVI を計算する",
        "result": "NDVI の区分ごとの面積",
        "ai": ("衛星データの学習用ツールで、Sentinel-2 の NDVI（植物の多さ）を2つの時期で比べました。", "この結果から何が読み取れるか、畑や林の状態について考えられること、確かめるときに見るべき点を教えてください。"),
        "cant": [
            "作物の種類や収穫の量は分かりません。NDVI は「緑の植物がどれだけあるか」の目安です",
            "耕作されていない畑（耕作放棄地）かどうかは、1つの時期では決められません。何年か続けて、育つはずの季節に緑にならないかを見ます",
            "畑1枚より小さい違いは見分けにくいです。画素は10m四方（広い範囲では、もっと粗くなります）",
            "雲や雲の影の所は計算しません。梅雨や冬の日本海側は、晴れた画像が足りないことがあります",
        ],
        "how": [
            "選んだ月ごとに、Microsoft Planetary Computer で Sentinel-2 の画像を探し、雲の少ない日を3日まで選びます",
            "範囲だけを切り出して、赤（B04）と近赤外（B08）と、雲や影の判定（SCL）を受け取ります。晴れた日から順に、雲や影でない画素を埋めます",
            "画素ごとに NDVI＝（近赤外−赤）÷（近赤外＋赤）を計算します。植物は近赤外をよく返し、赤を吸うので、植物が多いほど 1 に近くなります",
            "前と後の差が 0.15 以上の所を、地図で「下がった所」「上がった所」として色を付けます",
        ],
        "course": ("learn/analysis/#ch01", "NDVI のしくみを講座で学ぶ（解析エンジニア講座 第1回は無料）"),
    },
    "burn": {
        "title": "焼け跡・伐採を調べる",
        "eyebrow": "学習用の無料ツール（試作）",
        "lead": "地図で範囲を囲み、山火事や伐採の前と後の時期を選ぶと、光学衛星の画像で植物が大きく減った所と、その強さを出します。登録なし・無料です。",
        "desc": "地図で範囲を囲み、前と後の時期を選ぶと、Sentinel-2 の画像から dNBR を計算して、山火事の焼け跡や伐採で植物が減った所を出します。登録なし・無料。",
        "example": {"name": "2025年 大船渡市の山林火災（前の年の5月と、火災のあとの5月）", "bbox": [141.75, 39.0, 141.86, 39.08], "p0": [2024, 5], "p1": [2025, 5]},
        "run": "焼け跡・伐採を探す",
        "result": "変化の強さごとの面積",
        "ai": ("衛星データの学習用ツールで、Sentinel-2 の dNBR（焼け跡の強さの目安）を前と後の時期で比べました。", "この結果から読み取れること、焼け跡と伐採や季節の変化を見分けるときの注意点を教えてください。"),
        "cant": [
            "火事か、伐採か、季節の落葉や刈り取りかは見分けません。どれも「植物が減った」と出ます",
            "前と後の季節が違うと、落葉や雪で減ったように見えます。同じ季節どうし（前の年の同じ月など）で比べると取り違えが減ります",
            "強さの区分（0.10・0.27・0.44・0.66）は、米国地質調査所などで使われてきた目安で、日本の森林で確かめたものではありません",
            "雲・煙・影の所は計算しません。火事の直後は煙で見えないことがあります",
        ],
        "how": [
            "選んだ月ごとに Sentinel-2 の画像を探し、雲の少ない日を3日まで選びます",
            "近赤外（B08）と短波長赤外（B12）と、雲や影の判定（SCL）を受け取ります",
            "画素ごとに NBR＝（近赤外−短波長赤外）÷（近赤外＋短波長赤外）を計算します。焼けると近赤外が下がり、短波長赤外が上がるので、NBR は下がります",
            "前の NBR から後の NBR を引いた dNBR が大きいほど、植物が大きく減ったと考えます。0.27 以上を「中くらい以上」として面積を数えます",
        ],
        "course": ("learn/analysis/#ch01", "光学の画像のしくみを講座で学ぶ（解析エンジニア講座 第1回は無料）"),
    },
    "water": {
        "title": "水域と雪を調べる",
        "eyebrow": "学習用の無料ツール（試作）",
        "lead": "地図で範囲を囲み、2つの時期を選ぶと、光学衛星の画像で水と雪の広がりを出して比べます。ため池や湖の水位、山の雪の広がりの季節の違いを見る練習に使えます。登録なし・無料です。",
        "desc": "地図で範囲を囲み、2つの時期を選ぶと、Sentinel-2 の画像から水（NDWI）と雪（NDSI）の広がりを出して比べます。登録なし・無料。",
        "example": {"name": "富士山の山頂のあたり（2024年1月と7月）", "bbox": [138.68, 35.31, 138.78, 35.4], "p0": [2024, 1], "p1": [2024, 7]},
        "run": "水と雪を探す",
        "result": "水と雪の面積",
        "ai": ("衛星データの学習用ツールで、Sentinel-2 から水（NDWI）と雪（NDSI）の広がりを2つの時期で比べました。", "この結果から読み取れること、水や雪の判定を取り違えやすい場面を教えてください。"),
        "cant": [
            "雲の上や曇りの日は見えません。洪水のときは雲が多いので、浸水の範囲は「浸水域」（レーダー）のツールのほうが向いています",
            "建物の影・黒い屋根・山の影が水に、白い屋根や雲の残りが雪に、取り違えられることがあります",
            "幅10mより細い川や水路は見分けにくいです",
            "雪の深さや水の深さは分かりません。分かるのは広がりだけです",
        ],
        "how": [
            "選んだ月ごとに Sentinel-2 の画像を探し、雲の少ない日を3日まで選びます",
            "緑（B03）・近赤外（B08）・短波長赤外（B11）と、雲や影の判定（SCL）を受け取ります",
            "雪は NDSI＝（緑−短波長赤外）÷（緑＋短波長赤外）が 0.4 より大きく、近赤外か緑も明るい画素と、配信元の判定（SCL）が雪の画素にします",
            "水は NDWI＝（緑−近赤外）÷（緑＋近赤外）が 0 より大きく、短波長赤外も暗い画素にします。水は近赤外と短波長赤外をほとんど返さないためです",
        ],
        "course": ("learn/analysis/#ch01", "光学の画像のしくみを講座で学ぶ（解析エンジニア講座 第1回は無料）"),
    },
    "ash": {
        "title": "火山の降灰域を調べる",
        "eyebrow": "学習用の無料ツール（試作）",
        "lead": "地図で範囲を囲み、噴火の前と後の時期を選ぶと、光学衛星の画像で、植物が灰に覆われて緑が見えなくなった所の候補を出します。登録なし・無料です。",
        "desc": "地図で範囲を囲み、噴火の前と後の時期を選ぶと、Sentinel-2 の画像の NDVI の下がり方から、火山灰で植物が覆われた所の候補を出します。登録なし・無料。",
        "example": {"name": "2024年 インドネシアのルアン火山（3月と5月）", "bbox": [125.33, 2.26, 125.41, 2.34], "p0": [2024, 3], "p1": [2024, 5]},
        "run": "降灰の候補を探す",
        "result": "NDVI の下がり方ごとの面積",
        "ai": ("衛星データの学習用ツールで、噴火の前と後の Sentinel-2 の NDVI を比べ、植物が灰に覆われた可能性がある所を出しました。", "この結果から読み取れること、降灰とほかの理由（刈り取り・落葉・火事・噴石や火砕流）を見分けるときの注意点を教えてください。"),
        "cant": [
            "灰の厚さは分かりません。植物の葉が覆われるくらい（おおむね数mm〜数cm以上）積もらないと、緑の濃さは下がりません。薄い降灰はほとんど出ません",
            "もともと植物の少ない所（市街地・裸地・山頂の砂礫地）は、灰が積もっても出ません",
            "灰か、火砕流・溶岩・山火事・刈り取り・落葉かは見分けません。どれも「緑が減った」と出ます。前と後は同じ季節で比べてください",
            "噴煙や雲の下は見えません。噴火のすぐ後は、噴煙で使える画像が無いことがあります。雨で灰が流れると、時間がたつほど出にくくなります",
            "空を流れる火山灰の雲（噴煙）は、このツールでは見ません。気象衛星や Sentinel-5P などで見るものです",
        ],
        "how": [
            "選んだ月ごとに Sentinel-2 の画像を探し、雲の少ない日を3日まで選びます",
            "赤（B04）と近赤外（B08）と、雲や影の判定（SCL）を受け取ります",
            "画素ごとに NDVI＝（近赤外−赤）÷（近赤外＋赤）を計算します。灰で葉が覆われると近赤外が下がり、NDVI が下がります",
            "前の NDVI が 0.3 以上（植物があった）で、後に 0.2 以上下がり、後の NDVI が 0.3 より小さい所を「降灰の候補」にし、下がり方で3つに分けます",
        ],
        "course": ("learn/analysis/#ch01", "NDVI のしくみを講座で学ぶ（解析エンジニア講座 第1回は無料）"),
    },
    "rice": {
        "title": "田植えと稲の育ちを調べる",
        "eyebrow": "学習用の無料ツール（試作）",
        "lead": "地図で範囲を囲み、年を選ぶと、レーダー衛星の4〜9月の画像を並べて、水を張った田と稲の育ちを追い、水田の候補と田植えのころを出します。雲の多い梅雨でも撮れるレーダーならではの見方です。登録なし・無料です。",
        "desc": "地図で範囲を囲み、年を選ぶと、Sentinel-1 の4〜9月の画像（VH）から、水田の候補と田植えのころ、稲の育ちの移り変わりを出します。登録なし・無料。",
        "example": {"name": "秋田県 大潟村（2024年）", "bbox": [139.93, 39.97, 140.03, 40.04], "p0": [2024, 0], "p1": [2024, 0]},
        "series": True,
        "run": "水田と田植えのころを調べる",
        "result": "田植えのころごとの面積",
        "ai": ("衛星データの学習用ツールで、Sentinel-1 の VH の4〜9月の移り変わりから、水田の候補と田植えのころを推定しました。", "この結果から読み取れること、水田の判定を取り違えやすい場面、農業の現場で確かめるときに見るべき点を教えてください。"),
        "cant": [
            "作物が稲かどうかは決められません。「春に水を張ったように見え、夏に植物が茂った所」を水田の候補にしています。ハス田・水を張った畑・湿地も入ることがあります",
            "田植えの日そのものは分かりません。撮影は6〜12日おきなので、分かるのは「春に VH がいちばん低かった撮影の日」のあたりです",
            "収穫の量や、稲の品質は分かりません",
            "田1枚より小さい違いは見分けにくいです。画素は20m四方（広い範囲では、もっと粗くなります）で、ならしてから使っています",
            "山の斜面・建物のそばは、レーダーの影や強い反射で取り違えやすいです",
        ],
        "how": [
            "選んだ年の4〜9月に、Microsoft Planetary Computer で Sentinel-1 の画像（地形の補正つきの sentinel-1-rtc）を探し、いちばん多く撮っている軌道の画像をすべて使います（同じ向きから撮ったものどうしで比べるため）",
            "範囲だけを切り出して、VH（縦に出して横で受けた電波）の強さを受け取り、3×3の画素でならしてから dB にします",
            "水を張った田は、電波が鏡のように前へ反射して衛星に返らないので、VH がとても低く（およそ−20 dB 以下）なります。稲が育つと、葉や茎で電波が散って VH が上がります",
            "春（4〜6月）のいちばん低い値が−20 dB 以下で、夏（7月中旬〜9月中旬）のいちばん高い値が−19 dB 以上、その差が5 dB 以上の所を水田の候補にし、春にいちばん低かった日を田植えのころとしています",
        ],
        "course": ("learn/analysis/#ch05", "レーダーの画像の扱い方を講座で学ぶ（解析エンジニア講座 第5回）"),
        "credit": "Contains modified Copernicus Sentinel data {y}. Sentinel-1 RTC は Microsoft Planetary Computer から読み込み、このブラウザの中で計算しています。",
    },
    "landcover": {
        "title": "土地の使われ方を調べる",
        "eyebrow": "学習用の無料ツール（試作）",
        "lead": "地図で範囲を囲み、2つの年を選ぶと、衛星画像から作られた土地被覆の地図（森林・畑・建物など）を比べて、区分ごとの面積と変わった所を出します。登録なし・無料です。",
        "desc": "地図で範囲を囲み、2つの年を選ぶと、Sentinel-2 から作られた10mの土地被覆の地図を比べて、森林・畑・建物などの面積と変化を出します。登録なし・無料。",
        "example": {"name": "熊本県菊陽町のあたり（2018年と2023年）", "bbox": [130.77, 32.86, 130.84, 32.91], "p0": [2018], "p1": [2023]},
        "lc": [2017, 2023],
        "run": "土地の使われ方を比べる",
        "result": "区分ごとの面積",
        "ai": ("衛星データの学習用ツールで、Impact Observatory・Esri の年ごとの土地被覆の地図（10m）を2つの年で比べました。", "この結果から読み取れること、土地被覆の地図を使うときの注意点を教えてください。"),
        "cant": [
            "このツールは、他の機関が AI で作った地図を数えているだけです。地図そのものに誤りがあり、年によって同じ場所の区分が揺れることもあります",
            "畑と田、草地と畑のように似た区分は、取り違えやすいです",
            "区分は9つだけです。工場と住宅、ソーラー発電所と裸地のような違いは分かりません",
            "地図があるのは2017年から2023年までです",
        ],
        "how": [
            "Microsoft Planetary Computer で、選んだ年の土地被覆の地図（Impact Observatory・Esri の 10m Annual Land Use Land Cover）を探します。Sentinel-2 の1年分の画像から AI で作られた地図です",
            "範囲だけを切り出して受け取り、区分ごとの画素を数えて面積にします",
            "前の年と後の年で区分が違う画素を「変わった所」として、後の年の区分の色で出します",
        ],
        "course": ("learn/analysis/#ch01", "衛星画像のしくみを講座で学ぶ（解析エンジニア講座 第1回は無料）"),
    },
}


def _page(b, key, t):
    path = f"lab/{key}/index.html"
    r = b.rel(path)
    lc = "lc" in t
    ser = t.get("series")
    ex = t["example"]
    unit = "年" if lc or ser else "時期"
    if ser:
        pick = """<div class="fl-row"><label for="lb-y0" class="fl-lab">調べる年</label><select id="lb-y0"></select></div>"""
        plead = "調べる年を選びます。その年の4〜9月の画像を、すべて使います。"
    elif lc:
        pick = f"""<div class="fl-row"><label for="lb-y0" class="fl-lab">前の年</label><select id="lb-y0"></select>
<label for="lb-y1" class="fl-lab">後の年</label><select id="lb-y1"></select></div>"""
        plead = f"比べる2つの年を選びます。地図があるのは{t['lc'][0]}年から{t['lc'][1]}年までです。"
    else:
        pick = """<div class="fl-row"><span class="fl-lab">前の時期</span><select id="lb-y0" aria-label="前の時期の年"></select><select id="lb-m0" aria-label="前の時期の月"></select>
<span class="fl-lab">後の時期</span><select id="lb-y1" aria-label="後の時期の年"></select><select id="lb-m1" aria-label="後の時期の月"></select></div>"""
        plead = "比べる2つの月を選びます。その月の雲の少ない日を3日まで重ねて使います。季節の違いを見たくないときは、前の年の同じ月と比べてください。"
    cfg = {"tool": key, "example": {"bbox": ex["bbox"], "p0": ex["p0"], "p1": ex["p1"]},
           "aiHead": t["ai"][0], "aiTail": t["ai"][1], "credit": "Copernicus Sentinel data {y}" if not lc else "Impact Observatory, Microsoft, Esri (CC BY 4.0)"}
    if lc:
        cfg.update({"lcFrom": t["lc"][0], "lcTo": t["lc"][1]})
    li = lambda xs: "".join(f"<li>{x}</li>" for x in xs)
    body = b.pagehead(t["title"], t["lead"], ((r, "トップ"), (r + "lab/", "衛星データ解析"), ("", t["title"])), t["eyebrow"]) + f"""
<div class="wrap fl-wrap">
{lab_menu(r, key)}
<div class="fl-note"><b>学習用の無料ツール（試作）です。</b>無料で公開されている衛星データを、公開されている決まった手順で解析します。精度は確かめていません。結果は「目安」として受け止め、判断に使うときは地図や現地で確かめてください。</div>

<section class="fl-step" id="fl-s1"><h2><span>1</span>調べる範囲を囲む</h2>
<p class="fl-lead">「地図を開く」を押し、「範囲を描く」のあと、地図の上で四角の2つの角を順に押します。広さは 1〜100 km² まで（市町村の一部くらい）です。</p>
<div class="fl-row"><button type="button" class="btn line" id="fl-open">地図を開く</button>
<button type="button" class="btn line" id="fl-example">例を入れる（{b.esc(ex["name"])}）</button></div>
<div class="fl-map-wrap" id="fl-map-wrap" hidden>
  <div class="fl-row"><button type="button" class="btn small" id="fl-draw" aria-pressed="false">範囲を描く</button><span class="fl-tip" id="fl-tip"></span></div>
  <div id="fl-map" class="fl-map" role="application" aria-label="範囲を描く地図"></div>
</div>
<p class="fl-aoi" id="fl-aoi" aria-live="polite">まだ範囲がありません。</p>
<p class="fl-maphere" id="fl-maphere" hidden>地図は下の結果の欄に移りました。</p>
</section>

<section class="fl-step"><h2><span>2</span>{"調べる" if ser else "比べる"}{unit}を選ぶ</h2>
<p class="fl-lead">{plead}</p>
{pick}
<p class="fl-err" id="lb-perr" hidden></p>
</section>

<section class="fl-step"><h2><span>3</span>解析する</h2>
<div class="fl-row"><button type="button" class="btn gold big" id="fl-run" disabled>{t["run"]}</button></div>
<p class="fl-lead">画像を何枚か受け取るので、少し時間がかかることがあります。</p>
<ol class="fl-log" id="fl-log" aria-live="polite"></ol>
<p class="fl-err" id="fl-err" role="alert" hidden></p>
</section>

<section class="fl-result" id="fl-result" hidden>
<h2>結果</h2>
<div class="fl-report" id="fl-report"></div>
<div class="fl-layers" id="fl-layers" role="group" aria-label="地図に重ねるもの"></div>
<p class="fl-legend" id="fl-legend"></p>
<div id="fl-rmap"></div>
<div class="fl-tablewrap"><table class="fl-table" id="lb-table"></table></div>
<div class="fl-row fl-acts">
  <a class="btn" id="fl-ai" href="{r}ai/">この結果をサットAIに聞く</a>
  <button type="button" class="btn line" id="fl-png">結果の画像を保存</button>
  <a class="btn line" href="{r}{t["course"][0]}">{t["course"][1]}</a>
</div>
<div class="fl-cant"><h3>このツールでできないこと</h3><ul>{li(t["cant"])}</ul></div>
<p class="fl-credit">{(t.get("credit") or (LC_CREDIT if lc else S2_CREDIT)).replace("{y}", '<span id="fl-year"></span>')}</p>
</section>

<details class="fl-how"><summary>しくみ（どう計算しているか）</summary>
<ol>{li(t["how"])}</ol>
<p>計算はすべてこのブラウザの中で行い、当社のサーバーには何も送りません。描いた範囲と選んだ{unit}は、画像を探して受け取るために Microsoft Planetary Computer に送られます（<a href="{r}privacy/#pc">プライバシーポリシー</a>）。</p>
</details>
{cases_html(b, r, key)}
</div>
<noscript><p class="wrap">このツールは JavaScript を使います。</p></noscript>
<script>window.LAB = {json.dumps(cfg, ensure_ascii=False)};</script>"""
    if lc:   # 年の地図なので fl-year は使わない
        body = body.replace('<span id="fl-year"></span>', "")
        body = body.replace('<p class="fl-credit">', '<p class="fl-credit"><span id="fl-year" hidden></span>')
    extra = (f'<link rel="stylesheet" href="{r}assets/vendor/leaflet-1.9.4/leaflet.css">\n'
             f'<link rel="stylesheet" href="{r}assets/flood.css">\n'
             + ("" if LAB_READY[key] else '<meta name="robots" content="noindex">\n'))
    b.pub_page(path, t["title"] + "（学習用の無料ツール）", t["desc"], body, "lab/", extra_head=extra, page="lab",
               scripts=("assets/vendor/leaflet-1.9.4/leaflet.js", "assets/lab.js"))


def build(b):
    for key, t in TOOLS.items():
        _page(b, key, t)
