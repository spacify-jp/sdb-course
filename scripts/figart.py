#!/usr/bin/env python3
"""絵の図（地球と軌道、場面、断面、地図のような帯など）を、手で描いた SVG で作る。
型に流し込む図（scripts/figs.py の流れ・左右・カード・棒）では描けない、位置関係や場面を見せる図のためのもの。
使い方: python scripts/figart.py <出力フォルダ>   → <出力フォルダ>/<章>/<名前>.svg
色と書体は旧サイトの scripts/figures.py と同じ。スマホで読めるよう、幅 640 に対して文字は 19px 以上。
図に入れる事実は、そのステップの本文にあるものだけ。
"""
import math
import sys
from html import escape
from pathlib import Path

MAIN, DEEP, PALE, INK = "#2f5d94", "#0b1524", "#e6edf6", "#1a2433"
WARM, WARM_DEEP, WARM_PALE = "#ff6b2c", "#c2410c", "#ffeee5"
GRAY, GRAY_PALE = "#8a949c", "#eef1f3"
SUN, GREEN, WATER, RED = "#f5b731", "#5aa553", "#4f8fd6", "#e0403a"
FONT = "'Noto Sans CJK JP','Noto Sans JP','Hiragino Sans','Yu Gothic','Meiryo',sans-serif"
W = 640


def svg(h, title, body, bg="#ffffff"):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {h}" width="{W}" height="{h}" '
            f'font-family="{FONT}" role="img"><title>{escape(title)}</title>'
            f'<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
            f'<path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker>'
            f'<radialGradient id="earth" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#7fb2e8"/><stop offset="1" stop-color="#2f5d94"/></radialGradient>'
            f'<linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1524"/><stop offset="1" stop-color="#22324a"/></linearGradient>'
            f'<linearGradient id="day" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe4f7"/><stop offset="1" stop-color="#eef6fc"/></linearGradient>'
            f'</defs><rect width="{W}" height="{h}" rx="14" fill="{bg}" stroke="{PALE}" stroke-width="2"/>{body}</svg>\n')


def t(x, y, s, size=20, fill=INK, w=400, anchor="start", extra=""):
    lines = s.split("\n")
    if len(lines) == 1:
        return f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{w}" fill="{fill}" text-anchor="{anchor}" {extra}>{escape(s)}</text>'
    sp = "".join(f'<tspan x="{x}" dy="{0 if i == 0 else size * 1.3:.1f}">{escape(l)}</tspan>' for i, l in enumerate(lines))
    return f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{w}" fill="{fill}" text-anchor="{anchor}" {extra}>{sp}</text>'


def sat(x, y, s=1.0, color=MAIN, rot=0):
    """衛星の絵（本体と太陽電池パネル）"""
    return (f'<g transform="translate({x},{y}) rotate({rot}) scale({s})">'
            f'<rect x="-34" y="-7" width="22" height="14" rx="2" fill="#9cc3ea" stroke="{color}" stroke-width="2"/>'
            f'<line x1="-12" y1="0" x2="-8" y2="0" stroke="{color}" stroke-width="2"/>'
            f'<rect x="-8" y="-10" width="16" height="20" rx="3" fill="{color}"/>'
            f'<line x1="8" y1="0" x2="12" y2="0" stroke="{color}" stroke-width="2"/>'
            f'<rect x="12" y="-7" width="22" height="14" rx="2" fill="#9cc3ea" stroke="{color}" stroke-width="2"/></g>')


def cloud(x, y, s=1.0, fill="#ffffff", stroke="#b9c4cf"):
    return (f'<g transform="translate({x},{y}) scale({s})" fill="{fill}" stroke="{stroke}" stroke-width="2">'
            f'<path d="M-46,14 a18,18 0 0 1 6,-30 a24,24 0 0 1 42,-6 a20,20 0 0 1 36,12 a16,16 0 0 1 4,24 z"/></g>')


def house(x, y, s=1.0, fill="#d9c6a5"):
    return (f'<g transform="translate({x},{y}) scale({s})"><rect x="-12" y="-14" width="24" height="14" fill="{fill}" stroke="{INK}" stroke-width="1.5"/>'
            f'<path d="M-15,-14 L0,-26 L15,-14 z" fill="{WARM}" stroke="{INK}" stroke-width="1.5"/></g>')


def tree(x, y, s=1.0):
    return (f'<g transform="translate({x},{y}) scale({s})"><rect x="-2" y="-10" width="4" height="10" fill="#7a5a3a"/>'
            f'<circle cx="0" cy="-18" r="10" fill="{GREEN}"/></g>')


# ---------------- 第2章 ----------------

def orbit_scale():
    """軌道の高さを、地球と同じ縮尺で（第2章 s2）"""
    R = 36  # 地球の半径 6,371km
    k = R / 6371
    cx, cy = 320, 330
    leo, meo, geo = (6371 + 400) * k, (6371 + 20200) * k, (6371 + 35786) * k
    b = [t(24, 42, "軌道の高さを、地球と同じ縮尺で描くと", 24, DEEP, 700)]
    b.append(f'<circle cx="{cx}" cy="{cy}" r="{geo:.1f}" fill="none" stroke="{WARM}" stroke-width="3.5"/>')
    b.append(f'<circle cx="{cx}" cy="{cy}" r="{meo:.1f}" fill="none" stroke="{MAIN}" stroke-width="3.5" stroke-dasharray="10 7"/>')
    b.append(f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="url(#earth)"/>')
    b.append(f'<circle cx="{cx}" cy="{cy}" r="{leo:.1f}" fill="none" stroke="{DEEP}" stroke-width="2.5"/>')
    b.append(t(cx, cy + 7, "地球", 18, "#ffffff", 700, "middle"))
    a = math.radians(-40)
    b.append(sat(cx + geo * math.cos(a), cy + geo * math.sin(a), 0.9, WARM))
    a2 = math.radians(-145)
    b.append(sat(cx + meo * math.cos(a2), cy + meo * math.sin(a2), 0.8, MAIN))
    b.append(sat(cx + leo * math.cos(math.radians(-60)) + 6, cy + leo * math.sin(math.radians(-60)) - 6, 0.45, DEEP))
    y = 610
    rows = [(DEEP, "", "低軌道（ISSなど）", "高度約400km。約90分で1周。地球にほぼ貼りつく"),
            (MAIN, "10 7", "中軌道（GPS）", "高度約20,200km。約12時間で1周"),
            (WARM, "", "静止軌道", "高度35,786km。約1日で1周。止まって見える")]
    for i, (c, dash, name, sub) in enumerate(rows):
        yy = y + i * 62
        b.append(f'<line x1="28" y1="{yy-7}" x2="64" y2="{yy-7}" stroke="{c}" stroke-width="4" stroke-dasharray="{dash}"/>')
        b.append(t(76, yy, name, 21, c if c != DEEP else INK, 700))
        b.append(t(76, yy + 26, sub, 18, INK))
    return svg(810, "軌道の高さを地球と同じ縮尺で描いた図。低軌道（ISSは高度約400km、約90分で1周）は地球にほぼ貼りつき、中軌道のGPSは高度約20,200kmを約12時間で1周、静止軌道は高度35,786kmを約1日で1周し地上から止まって見える", "".join(b))


def optical_sar_scene():
    """光学とSAR：昼と夜、雲（第2章 s1）"""
    H = 470
    b = []
    # 左：昼
    b.append(f'<rect x="2" y="2" width="318" height="{H-4}" rx="12" fill="url(#day)"/>')
    b.append(f'<rect x="320" y="2" width="318" height="{H-4}" rx="12" fill="url(#night)"/>')
    b.append(f'<rect x="318" y="2" width="4" height="{H-4}" fill="#ffffff"/>')
    # 太陽と月
    b.append(f'<circle cx="54" cy="66" r="26" fill="{SUN}"/>' + "".join(
        f'<line x1="{54+34*math.cos(math.radians(a)):.0f}" y1="{66+34*math.sin(math.radians(a)):.0f}" x2="{54+44*math.cos(math.radians(a)):.0f}" y2="{66+44*math.sin(math.radians(a)):.0f}" stroke="{SUN}" stroke-width="4" stroke-linecap="round"/>'
        for a in range(0, 360, 45)))
    b.append(f'<circle cx="590" cy="60" r="20" fill="#f4f1d0"/><circle cx="600" cy="54" r="18" fill="#0b1524"/>')
    for (x, y) in [(360, 40), (420, 80), (520, 36), (470, 120), (380, 150), (610, 130)]:
        b.append(f'<circle cx="{x}" cy="{y}" r="2" fill="#ffffff"/>')
    # 地面
    b.append(f'<path d="M2,380 L318,380 L318,{H-2} L2,{H-2} z" fill="#bfe0a8"/>')
    b.append(f'<path d="M322,380 L638,380 L638,{H-2} L322,{H-2} z" fill="#2c3d2a"/>')
    for x in (60, 100, 250, 290):
        b.append(house(x, 380, 1.1))
    for x in (150, 190):
        b.append(tree(x, 380, 1.2))
    for x in (380, 420, 570, 610):
        b.append(house(x, 380, 1.1, "#6b5d47"))
    for x in (470, 510):
        b.append(tree(x, 380, 1.2))
    # 光学衛星：光の反射を受ける。右半分は雲で隠れる
    b.append(sat(170, 70, 1.1, MAIN))
    b.append(f'<line x1="70" y1="96" x2="110" y2="370" stroke="{SUN}" stroke-width="4" marker-end="url(#ah)"/>')
    b.append(f'<line x1="112" y1="370" x2="160" y2="96" stroke="{SUN}" stroke-width="4" marker-end="url(#ah)"/>')
    b.append(cloud(262, 250, 1.3))
    b.append(f'<line x1="268" y1="232" x2="190" y2="98" stroke="{GRAY}" stroke-width="3" stroke-dasharray="6 6"/>')
    b.append(t(236, 300, "✕", 30, RED, 700, "middle"))
    b.append(t(18, 186, "光学衛星", 23, DEEP, 700))
    b.append(t(18, 212, "日光の照り返しを撮る", 19, INK))
    b.append(t(160, 420, "雲の下と夜は撮れない", 20, RED, 700, "middle"))
    b.append(t(160, 448, "景色は目で見たように読みやすい", 18, INK, 400, "middle"))
    # SAR衛星：自分で電波を出す、雲を通る
    b.append(sat(480, 92, 1.1, WARM))
    b.append(cloud(470, 240, 1.3, "#3b4a60", "#59687e"))
    for i, off in enumerate((0, 16, 32)):
        b.append(f'<path d="M{468-off},{120+off*0.6} Q{430-off},{250} {420-off*0.4},{368}" fill="none" stroke="{WARM}" stroke-width="3.5" stroke-dasharray="{8 if i else 0} {6 if i else 0}" />')
    b.append(f'<path d="M424,368 Q470,250 486,118" fill="none" stroke="{SUN}" stroke-width="3" stroke-dasharray="4 6" marker-end="url(#ah)"/>')
    b.append(t(532, 186, "SAR衛星", 23, "#ffd2bd", 700))
    b.append(t(532, 212, "電波を\n自分で出す", 19, "#ffffff"))
    b.append(t(480, 420, "雲を通して、夜でも撮れる", 20, "#ffd2bd", 700, "middle"))
    b.append(t(480, 448, "見え方が写真と違い、慣れが要る", 18, "#ffffff", 400, "middle"))
    return svg(H, "光学衛星とSAR衛星の違い。光学衛星は日光の照り返しを撮るので、雲の下と夜は撮れないが、景色は目で見たように読みやすい。SAR衛星は自分で電波を出して測るので、雲を通して夜でも撮れるが、見え方が写真と違い読み取りに慣れが要る", "".join(b))


def swath_fill():
    """観測の帯が日ごとにずれて、すき間を埋める（第2章 s6、Sentinel-2の例）"""
    H = 470
    b = [t(24, 42, "帯を毎日少しずつずらして、すき間を埋める", 24, DEEP, 700),
         t(24, 70, "Sentinel-2（観測幅290km）の例。赤道の一部を上から見た模式図", 18, GRAY)]
    x0, y0, y1 = 40, 130, 320
    sw = 50
    b.append(f'<rect x="{x0}" y="{y0}" width="{sw*11}" height="{y1-y0}" fill="{GRAY_PALE}"/>')
    order = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1]
    for i, d in enumerate(order):
        x = x0 + i * sw
        if d == 1:
            fill, op, col = MAIN, 1, "#ffffff"
        else:
            fill, op, col = WARM, 0.18 + 0.07 * d, WARM_DEEP
        b.append(f'<rect x="{x+1}" y="{y0}" width="{sw-2}" height="{y1-y0}" fill="{fill}" fill-opacity="{op:.2f}"/>')
        b.append(t(x + sw / 2, (y0 + y1) / 2 + 8, str(d), 22, col, 700, "middle"))
    b.append(t(x0 + sw / 2, y0 - 12, "1日目", 18, MAIN, 700, "middle"))
    b.append(t(x0 + sw * 10.5, y0 - 12, "1日目", 18, MAIN, 700, "middle"))
    b.append(t(x0 + sw * 5.5, y0 - 12, "2日目から少しずつ横へ", 18, WARM_DEEP, 700, "middle"))
    b.append(f'<line x1="{x0+sw/2}" y1="{y1+26}" x2="{x0+sw*10.5}" y2="{y1+26}" stroke="{DEEP}" stroke-width="2.5" marker-start="url(#ah)" marker-end="url(#ah)"/>')
    b.append(t(x0 + sw * 5.5, y1 + 58, "隣り合う1日目の帯は、赤道で約2,800km離れる", 19, DEEP, 700, "middle"))
    b.append(t(24, H - 52, "幅290kmの帯が10本ほどで2,800kmのすき間が埋まる", 19, INK))
    b.append(t(24, H - 22, "→ 1機の回帰日数は10日（2機なら赤道で5日ごと）", 19, INK, 700))
    return svg(H, "観測の帯が日ごとにずれてすき間を埋める模式図（Sentinel-2の例）。隣り合う1日目の帯は赤道で約2,800km離れ、幅290kmの帯が毎日少しずつ横へずれて、10本ほどですき間が埋まる。1機の回帰日数は10日、2機なら赤道で5日ごと", "".join(b))


def qzss_eight():
    """みちびきの準天頂軌道の8の字（第2章 s4）"""
    H = 560
    b = [t(24, 42, "みちびきの真下の点は、8の字を描く", 24, DEEP, 700),
         t(24, 70, "地上から見た模式図。周期は静止軌道と同じ約1日", 18, GRAY)]
    cx, eq = 300, 330
    # 経緯線
    for y in range(110, 520, 50):
        b.append(f'<line x1="40" y1="{y}" x2="600" y2="{y}" stroke="{PALE}" stroke-width="1.5"/>')
    b.append(f'<line x1="40" y1="{eq}" x2="600" y2="{eq}" stroke="{GRAY}" stroke-width="2.5" stroke-dasharray="10 6"/>')
    b.append(t(596, eq - 10, "赤道", 19, GRAY, 700, "end"))
    b.append(f'<rect x="40" y="96" width="560" height="{eq-96}" fill="{WARM_PALE}" fill-opacity="0.45"/>')
    # 8の字（北は大きく、南は小さく）
    north = f"M{cx},{eq} C{cx+120},{eq-60} {cx+90},{eq-230} {cx},{eq-226} C{cx-90},{eq-230} {cx-120},{eq-60} {cx},{eq}"
    south = f"M{cx},{eq} C{cx+80},{eq+40} {cx+70},{eq+170} {cx},{eq+172} C{cx-70},{eq+170} {cx-80},{eq+40} {cx},{eq}"
    b.append(f'<path d="{north}" fill="none" stroke="{WARM}" stroke-width="5"/>')
    b.append(f'<path d="{south}" fill="none" stroke="{MAIN}" stroke-width="5"/>')
    b.append(sat(cx, eq - 226, 0.9, WARM))
    b.append(t(cx + 110, eq - 150, "北半球に約13時間", 22, WARM_DEEP, 700))
    b.append(t(cx + 110, eq - 122, "遠ざかってゆっくり動く\n→ 日本の近くに長くいる", 19, INK))
    b.append(t(cx + 90, eq + 110, "南半球に約11時間", 22, MAIN, 700))
    # 静止軌道の1機
    gx = 140
    b.append(sat(gx, eq, 0.8, GRAY))
    b.append(t(gx, eq + 44, "静止軌道の1機は\n赤道の上から動かない", 18, INK, 400, "middle"))
    b.append(t(24, H - 22, "東京付近から見ると、1機が仰角70度以上の高い空に8時間とどまる", 18, INK, 700))
    return svg(H, "みちびきの準天頂軌道の模式図。周期は静止軌道と同じ約1日のまま軌道面を傾けているので、地上から見ると赤道をはさんで8の字を描く。北半球では地球から遠ざかってゆっくり動くので約13時間、南半球に約11時間いる。東京付近から見ると1機が仰角70度以上に8時間とどまる。静止軌道の1機は赤道の上から動かない", "".join(b))


def height_res():
    """高さと分解能・観測幅（第2章 s5）断面図"""
    H = 540
    b = [t(24, 42, "低く飛ぶほど細かく、幅は狭くなる", 24, DEEP, 700),
         t(24, 70, "同じカメラを高度600kmから300kmに下ろした模式図", 18, GRAY)]
    ground = 420
    b.append(f'<rect x="2" y="{ground}" width="636" height="{H-ground-2}" fill="#bfe0a8"/>')
    def cone(x, y, half, col, label, l1, l2):
        out = [f'<polygon points="{x},{y+14} {x-half},{ground} {x+half},{ground}" fill="{col}" fill-opacity="0.14" stroke="{col}" stroke-width="2"/>']
        # 1画素が受け持つ地上の幅（4画素ぶん）
        for i in range(4):
            px = half / 2
            out.append(f'<line x1="{x}" y1="{y+14}" x2="{x-half+px*i:.1f}" y2="{ground}" stroke="{col}" stroke-width="1" stroke-opacity="0.5"/>')
            out.append(f'<rect x="{x-half+px*i+1:.1f}" y="{ground}" width="{px-2:.1f}" height="18" fill="{col}" fill-opacity="{0.35 + 0.2*(i%2):.2f}"/>')
        out += [sat(x, y, 1.0, col), t(x + 44, y + 7, label, 21, col, 700),
                f'<line x1="{x-half}" y1="{ground+36}" x2="{x+half}" y2="{ground+36}" stroke="{col}" stroke-width="3" marker-start="url(#ah)" marker-end="url(#ah)"/>',
                t(x, ground + 68, l1, 19, col, 700, "middle"), t(x, ground + 94, l2, 18, INK, 400, "middle")]
        return "".join(out)
    b.append(cone(170, 110, 140, MAIN, "高度600km", "観測幅が広い", "1画素の幅も大きい"))
    b.append(cone(470, 265, 70, WARM, "高度300km", "観測幅は半分", "1画素の幅も半分＝細かい"))
    b.append(t(350, 140, "1画素が見込む角度は\nどちらも同じ", 18, INK))
    return svg(H, "高さと分解能と観測幅の関係の模式図。同じカメラを高度600kmから300kmに下ろすと、1画素が地上で受け持つ幅も、一度に撮れる帯の幅である観測幅も、どちらもおよそ半分になる", "".join(b))


def geo_delay():
    """静止衛星の中継の遅れ（第2章 s1）数字を大きく"""
    H = 430
    b = []
    # 地球の弧
    b.append(f'<path d="M2,360 Q320,300 638,360 L638,428 L2,428 z" fill="url(#earth)"/>')
    b.append(sat(320, 82, 1.2, WARM))
    b.append(t(320, 44, "静止衛星（高さ約35,800km）", 20, WARM_DEEP, 700, "middle"))
    # 地上局
    for x in (90, 550):
        b.append(f'<g transform="translate({x},336)"><path d="M-14,0 L14,0 L0,-14 z" fill="{INK}"/><path d="M-18,-20 a18,12 0 0 0 36,0" fill="#ffffff" stroke="{INK}" stroke-width="2"/></g>')
    b.append(f'<line x1="96" y1="312" x2="300" y2="100" stroke="{WARM}" stroke-width="3.5" stroke-dasharray="10 6" marker-end="url(#ah)"/>')
    b.append(f'<line x1="340" y1="100" x2="544" y2="312" stroke="{WARM}" stroke-width="3.5" stroke-dasharray="10 6" marker-end="url(#ah)"/>')
    b.append(t(320, 182, "0.24", 78, DEEP, 800, "middle"))
    b.append(t(320, 226, "秒", 24, DEEP, 700, "middle"))
    b.append(t(320, 262, "1回の中継で電波が走る距離は\n少なくとも約7万2千km（高さの2倍）", 18, INK, 400, "middle"))
    b.append(t(320, 400, "問いかけに返事が届くまで 約0.5秒 あく", 20, "#ffffff", 700, "middle"))
    return svg(H, "静止衛星の中継の遅れ。地上から静止衛星を経て別の地上局に届くまでに、電波は少なくとも約7万2千km（高さの2倍）を走り、光の速さでも1回の中継で約0.24秒かかる。問いかけに返事が届くまで0.5秒ほどあく", "".join(b))


def inclination_reach():
    """軌道の傾きと、真下の点が届く緯度（第2章 s3）"""
    H = 600
    b = [t(24, 42, "傾きが大きいほど、北と南の遠くまで届く", 24, DEEP, 700),
         t(24, 70, "地球を横から見た模式図。線は真下の点が届く緯度", 18, GRAY)]
    cx, cy, R = 170, 320, 135
    b.append(f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="url(#earth)"/>')
    b.append(f'<line x1="{cx-R-30}" y1="{cy}" x2="{cx+R+30}" y2="{cy}" stroke="#ffffff" stroke-width="2" stroke-dasharray="8 6"/>')
    b.append(t(cx - R - 28, cy - 8, "赤道", 18, DEEP, 700))
    rows = [(35, GREEN, "TRMM 35度", "熱帯の雨を集中して測る"), (51.6, WARM, "ISS 約51.6度", "日本は通るが、\n北極圏は通らない"),
            (82, MAIN, "太陽同期 98度前後", "極の近くを通り、\n地球全体の上へ")]
    for k, (deg, col, name, sub) in enumerate(rows):
        a = math.radians(deg)
        y = cy - R * math.sin(a)
        x = cx + R * math.cos(a)
        yb = cy + R * math.sin(a)
        b.append(f'<line x1="{cx - R*math.cos(a):.1f}" y1="{yb:.1f}" x2="{x:.1f}" y2="{y:.1f}" stroke="{col}" stroke-width="4"/>')
        b.append(f'<line x1="{cx - R*math.cos(a):.1f}" y1="{y:.1f}" x2="{x:.1f}" y2="{y:.1f}" stroke="{col}" stroke-width="2.5" stroke-dasharray="6 5"/>')
        b.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="7" fill="{col}" stroke="#ffffff" stroke-width="2"/>')
        ly = 150 + (2 - k) * 120
        b.append(f'<line x1="{x+8:.1f}" y1="{y:.1f}" x2="350" y2="{ly-6}" stroke="{col}" stroke-width="1.5"/>')
        b.append(t(356, ly, name, 21, col if col != GREEN else "#2f6b2c", 700))
        b.append(t(356, ly + 26, sub, 17, INK))
    b.append(t(24, H - 50, "傾きが90度以下なら、真下の点が届く緯度の上限は傾きと同じ", 18, INK, 700))
    b.append(t(24, H - 22, "（太陽同期軌道は98度前後。極の近くまで届く）", 17, GRAY))
    return svg(H, "軌道の傾きと真下の点が届く緯度。TRMMは傾き35度で赤道の近くを集中して回る。ISSは約51.6度で北緯と南緯51.6度の間を行き来し、日本は通るが北極圏は通らない。太陽同期軌道は98度前後で極の近くを通り、地球全体の上を通る", "".join(b))


def sso_vs_geo():
    """静止軌道と太陽同期軌道の違い（第2章 s3）"""
    H = 560
    b = [t(24, 42, "合わせている相手が違う", 24, DEEP, 700)]
    # 左：静止軌道（地球の自転に合わせる）
    b.append(f'<rect x="20" y="64" width="292" height="380" rx="14" fill="{PALE}"/>')
    b.append(f'<rect x="328" y="64" width="292" height="380" rx="14" fill="{WARM_PALE}"/>')
    cx, cy = 166, 250
    b.append(f'<circle cx="{cx}" cy="{cy}" r="58" fill="url(#earth)"/>')
    b.append(f'<ellipse cx="{cx}" cy="{cy}" rx="120" ry="34" fill="none" stroke="{MAIN}" stroke-width="3.5"/>')
    b.append(f'<path d="M{cx-30},{cy-70} A40,14 0 1,1 {cx+30},{cy-70}" fill="none" stroke="{DEEP}" stroke-width="3" marker-end="url(#ah)"/>')
    b.append(t(cx, cy - 108, "地球の自転", 18, DEEP, 700, "middle"))
    b.append(sat(cx + 112, cy + 14, 0.8, MAIN))
    b.append(f'<line x1="{cx+104}" y1="{cy+20}" x2="{cx+50}" y2="{cy+18}" stroke="{WARM}" stroke-width="3" stroke-dasharray="6 5" marker-end="url(#ah)"/>')
    b.append(t(cx, 360, "静止軌道", 23, MAIN, 700, "middle"))
    b.append(t(cx, 388, "赤道上空35,786km", 18, INK, 400, "middle"))
    b.append(t(cx, 414, "いつも同じ場所の上", 18, INK, 700, "middle"))
    # 右：太陽同期（太陽に合わせる）
    sx, sy = 474, 250
    b.append(f'<g transform="translate(360,120)">' + "".join(
        f'<line x1="{28*math.cos(math.radians(a)):.0f}" y1="{28*math.sin(math.radians(a)):.0f}" x2="{38*math.cos(math.radians(a)):.0f}" y2="{38*math.sin(math.radians(a)):.0f}" stroke="{SUN}" stroke-width="4" stroke-linecap="round"/>'
        for a in range(0, 360, 45)) + f'<circle r="20" fill="{SUN}"/></g>')
    b.append(t(360, 182, "太陽", 18, "#8a5f00", 700, "middle"))
    b.append(f'<circle cx="{sx}" cy="{sy}" r="58" fill="url(#earth)"/>')
    b.append(f'<path d="M{sx},{sy} m0,-58 a58,58 0 0,1 0,116 z" fill="#0b1524" opacity="0.35"/>')
    b.append(f'<ellipse cx="{sx}" cy="{sy}" rx="26" ry="96" fill="none" stroke="{WARM}" stroke-width="3.5" transform="rotate(-8 {sx} {sy})"/>')
    b.append(sat(sx - 18, sy - 92, 0.7, WARM))
    b.append(f'<line x1="392" y1="140" x2="440" y2="190" stroke="{SUN}" stroke-width="3" stroke-dasharray="5 5"/>')
    b.append(t(sx, 360, "太陽同期軌道", 23, WARM_DEEP, 700, "middle"))
    b.append(t(sx, 388, "高度およそ600〜800km", 18, INK, 400, "middle"))
    b.append(t(sx, 414, "太陽との向きを保つ", 18, INK, 700, "middle"))
    b.append(t(24, 486, "静止は、いつ見ても同じ場所の上にいる", 19, MAIN, 700))
    b.append(t(24, 516, "太陽同期は、同じ緯度の上空を、毎回同じ地方時に通る", 19, WARM_DEEP, 700))
    return svg(H, "静止軌道と太陽同期軌道の違い。静止軌道は赤道上空35,786kmで地球の自転に合わせ、いつも同じ場所の上にいる。太陽同期軌道は高度およそ600〜800kmで太陽に対する軌道面の向きを保ち、同じ緯度の上空を毎回同じ地方時に通る", "".join(b))


def smallsat_sizes():
    """小型衛星の分け方（第1章）"""
    H = 420
    b = [t(24, 42, "重さで分ける小型衛星（NASAの分け方）", 24, DEEP, 700),
         t(24, 70, "180kg未満が小型衛星", 18, GRAY)]
    gy = 260
    b.append(f'<line x1="24" y1="{gy}" x2="616" y2="{gy}" stroke="{GRAY}" stroke-width="2"/>')
    for x, s, name, w in ((96, 2.2, "ミニ衛星", "100〜180kg"), (250, 1.4, "マイクロ衛星", "10〜100kg"), (386, 0.85, "ナノ衛星", "1〜10kg")):
        b.append(sat(x, gy - 22 * s - 10, s, MAIN))
        b.append(t(x, gy + 36, name, 21, DEEP, 700, "middle"))
        b.append(t(x, gy + 62, w, 19, INK, 400, "middle"))
    # キューブサット
    cx, cy = 548, gy - 40
    b.append(f'<g transform="translate({cx},{cy})"><path d="M-22,-10 L0,-22 L22,-10 L0,2 Z" fill="#cfe0f2" stroke="{WARM}" stroke-width="2.5"/>'
             f'<path d="M-22,-10 L-22,16 L0,28 L0,2 Z" fill="#9cc3ea" stroke="{WARM}" stroke-width="2.5"/><path d="M22,-10 L22,16 L0,28 L0,2 Z" fill="#7aa9d8" stroke="{WARM}" stroke-width="2.5"/></g>')
    b.append(t(548, gy + 36, "キューブサット", 20, WARM_DEEP, 700, "middle"))
    b.append(t(548, gy + 62, "10cm角が1単位", 17, INK, 400, "middle"))
    b.append(f'<line x1="466" y1="110" x2="466" y2="{gy+70}" stroke="{WARM}" stroke-width="2" stroke-dasharray="6 6"/>')
    b.append(t(24, H - 60, "キューブサットは重さではなく、形の規格", 19, WARM_DEEP, 700))
    return svg(H, "NASAの小型衛星の分け方。180kg未満が小型衛星で、100〜180kgがミニ衛星、10〜100kgがマイクロ衛星、1〜10kgがナノ衛星。キューブサットは重さではなく、10cm角を1単位とする形の規格", "".join(b))


FIGS = {
    "ch02/orbit-scale": orbit_scale,
    "ch02/optical-sar-scene": optical_sar_scene,
    "ch02/swath-fill": swath_fill,
    "ch02/qzss-eight": qzss_eight,
    "ch02/height-res": height_res,
    "ch02/geo-delay": geo_delay,
    "ch02/inclination": inclination_reach,
    "ch02/sso-vs-geo": sso_vs_geo,
    "ch01/smallsat": smallsat_sizes,
}

if __name__ == "__main__":
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/figart")
    for k, f in FIGS.items():
        p = out / f"{k}.svg"
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(f(), encoding="utf-8")
    print(f"絵の図を {len(FIGS)} 枚作りました → {out}")
