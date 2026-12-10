"""絵の図の部品と型（scripts/figart.py と scripts/figs.py から使う）。
- 部品（アイコン）：旧サイトの scripts/icons.py の30種に、講座で要るもの（ロケット、地上局、書類、船、工場など）を足す
- 型（type）：art-icons（絵つきカード）、art-road（道のり）、art-timeline（年表）、art-cycle（まわる図）、
  art-bignum（大きな数字）、art-layers（層）、art-vs（場面の絵で比べる）、art-koma（コマ割り。手順の標準の図解）
スマホで読めるよう、幅 640 に対して本文の文字は 18px 以上。
"""
import math
import sys
from html import escape
from pathlib import Path

MAIN, DEEP, PALE, INK = "#2f5d94", "#0b1524", "#e6edf6", "#1a2433"
WARM, WARM_DEEP, WARM_PALE = "#ff6b2c", "#c2410c", "#ffeee5"
GRAY, GRAY_PALE = "#8a949c", "#eef1f3"
SUN, GREEN, WATER, RED, GOLD = "#f5b731", "#5aa553", "#4f8fd6", "#e0403a", "#e0a21b"
FONT = "'Noto Sans CJK JP','Noto Sans JP','Hiragino Sans','Yu Gothic','Meiryo',sans-serif"
W = 640
ROLE = {"satellite": (MAIN, PALE, DEEP), "human": (WARM, WARM_PALE, WARM_DEEP), "none": (GRAY, GRAY_PALE, INK),
        "gold": (GOLD, "#fbf1d9", "#8a5f00"), "green": (GREEN, "#e4f3e0", "#2f6b2c")}

_icons = None


def base_icons():
    global _icons
    if _icons is None:
        for p in (Path(__file__).resolve().parents[2] / "spacify-jp/eisei-kouza/scripts", Path("/home/user/spacify-jp/eisei-kouza/scripts")):
            if (p / "icons.py").exists():
                sys.path.insert(0, str(p))
                break
        import icons as _i
        _icons = _i
    return _icons


def g(cx, cy, size, body):
    s = size / 100
    return f'<g transform="translate({cx - size / 2:.1f},{cy - size / 2:.1f}) scale({s:.4f})">{body}</g>'


# ---- 足した部品（100×100 の座標） ----
def rocket(c=MAIN):
    return (f'<path d="M50,6 C66,20 70,44 66,70 L34,70 C30,44 34,20 50,6 Z" fill="#ffffff" stroke="{c}" stroke-width="4"/>'
            f'<circle cx="50" cy="36" r="8" fill="{c}"/><path d="M34,56 L20,76 L34,72 Z M66,56 L80,76 L66,72 Z" fill="{c}"/>'
            f'<path d="M40,72 L50,96 L60,72 Z" fill="{SUN}"/>')


def antenna(c=MAIN):
    return (f'<path d="M18,30 A36,30 0 0,0 82,52 Z" fill="#ffffff" stroke="{c}" stroke-width="4"/>'
            f'<line x1="50" y1="41" x2="66" y2="22" stroke="{c}" stroke-width="3"/><circle cx="67" cy="20" r="4" fill="{c}"/>'
            f'<path d="M44,50 L36,90 L64,90 L56,50" fill="{c}"/><rect x="26" y="88" width="48" height="6" rx="2" fill="{INK}"/>')


def document(c=MAIN):
    return (f'<path d="M24,8 L64,8 L80,24 L80,92 L24,92 Z" fill="#ffffff" stroke="{c}" stroke-width="4"/>'
            f'<path d="M64,8 L64,24 L80,24" fill="none" stroke="{c}" stroke-width="4"/>'
            + "".join(f'<line x1="34" y1="{y}" x2="70" y2="{y}" stroke="{c}" stroke-width="4" stroke-linecap="round"/>' for y in (40, 54, 68)))


def law(c=MAIN):
    return (f'<line x1="50" y1="12" x2="50" y2="86" stroke="{c}" stroke-width="5"/><line x1="18" y1="24" x2="82" y2="24" stroke="{c}" stroke-width="5"/>'
            f'<path d="M18,24 L6,54 L30,54 Z M82,24 L70,54 L94,54 Z" fill="{PALE}" stroke="{c}" stroke-width="3"/>'
            f'<path d="M6,54 A12,8 0 0,0 30,54 Z M70,54 A12,8 0 0,0 94,54 Z" fill="{c}"/><rect x="30" y="84" width="40" height="8" rx="2" fill="{c}"/>')


def ship(c=MAIN):
    return (f'<path d="M8,60 L92,60 L80,82 L20,82 Z" fill="{c}"/><rect x="30" y="38" width="40" height="22" fill="#ffffff" stroke="{c}" stroke-width="4"/>'
            f'<rect x="44" y="20" width="10" height="18" fill="{c}"/><path d="M4,90 Q15,84 26,90 T48,90 T70,90 T96,90" fill="none" stroke="{WATER}" stroke-width="4"/>')


def factory(c=MAIN):
    return (f'<path d="M8,90 L8,48 L30,60 L30,48 L52,60 L52,48 L74,60 L74,20 L90,20 L90,90 Z" fill="{PALE}" stroke="{c}" stroke-width="4" stroke-linejoin="round"/>'
            + "".join(f'<rect x="{x}" y="70" width="10" height="10" fill="{c}"/>' for x in (16, 38, 60)))


def globe(c=MAIN):
    return (f'<circle cx="50" cy="50" r="40" fill="{WATER}" stroke="{c}" stroke-width="3"/>'
            f'<path d="M30,26 Q44,22 46,36 Q40,48 50,56 Q46,70 34,72 Q24,56 28,44 Z M60,20 Q76,26 82,44 Q70,46 62,38 Z M62,60 Q76,58 78,70 Q68,84 60,78 Z" fill="{GREEN}"/>'
            f'<ellipse cx="50" cy="50" rx="40" ry="14" fill="none" stroke="#ffffff" stroke-opacity="0.6" stroke-width="2"/>')


def chart(c=MAIN):
    return (f'<rect x="8" y="8" width="84" height="84" rx="8" fill="#ffffff" stroke="{c}" stroke-width="4"/>'
            f'<rect x="22" y="56" width="12" height="24" fill="{c}"/><rect x="44" y="40" width="12" height="40" fill="{c}"/><rect x="66" y="24" width="12" height="56" fill="{WARM}"/>')


def gear(c=MAIN):
    teeth = "".join(f'<rect x="44" y="4" width="12" height="18" rx="2" fill="{c}" transform="rotate({a} 50 50)"/>' for a in range(0, 360, 45))
    return teeth + f'<circle cx="50" cy="50" r="30" fill="{c}"/><circle cx="50" cy="50" r="12" fill="#ffffff"/>'


def handshake(c=WARM):
    return (f'<path d="M6,44 L28,30 L50,40 L72,30 L94,44 L74,70 Q66,78 58,72 L50,66 L42,72 Q34,78 26,70 Z" fill="{WARM_PALE}" stroke="{c}" stroke-width="4" stroke-linejoin="round"/>'
            f'<path d="M36,50 L50,62 M44,44 L60,58 M54,40 L68,52" stroke="{c}" stroke-width="4" stroke-linecap="round"/>')


def clock(c=MAIN):
    return (f'<circle cx="50" cy="50" r="40" fill="#ffffff" stroke="{c}" stroke-width="5"/>'
            f'<line x1="50" y1="50" x2="50" y2="24" stroke="{c}" stroke-width="5" stroke-linecap="round"/><line x1="50" y1="50" x2="68" y2="60" stroke="{WARM}" stroke-width="5" stroke-linecap="round"/>')


def computer(c=MAIN):
    return (f'<rect x="10" y="14" width="80" height="54" rx="5" fill="#ffffff" stroke="{c}" stroke-width="4"/>'
            f'<rect x="18" y="22" width="64" height="38" fill="{PALE}"/><path d="M24,52 L40,38 L52,46 L74,28" fill="none" stroke="{WARM}" stroke-width="4"/>'
            f'<path d="M40,68 L36,84 L64,84 L60,68" fill="{c}"/><rect x="26" y="84" width="48" height="6" rx="2" fill="{c}"/>')


def lock(c=MAIN):
    return (f'<path d="M30,46 L30,32 A20,20 0 0,1 70,32 L70,46" fill="none" stroke="{c}" stroke-width="7"/>'
            f'<rect x="18" y="44" width="64" height="48" rx="8" fill="{c}"/><circle cx="50" cy="64" r="7" fill="#ffffff"/><rect x="47" y="64" width="6" height="14" fill="#ffffff"/>')


def pin(c=WARM):
    return f'<path d="M50,94 C30,64 18,52 18,36 A32,32 0 0,1 82,36 C82,52 70,64 50,94 Z" fill="{c}"/><circle cx="50" cy="36" r="12" fill="#ffffff"/>'


def yen(c=GOLD):
    return (f'<circle cx="50" cy="50" r="40" fill="#fbf1d9" stroke="{c}" stroke-width="5"/>'
            f'<path d="M34,26 L50,48 L66,26 M50,48 L50,76 M36,54 L64,54 M36,66 L64,66" fill="none" stroke="#8a5f00" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>')


def books(c=MAIN):
    return (f'<rect x="12" y="20" width="18" height="70" fill="{c}"/><rect x="32" y="12" width="18" height="78" fill="{WARM}"/>'
            f'<rect x="52" y="26" width="18" height="64" fill="{GREEN}"/><rect x="72" y="18" width="16" height="72" fill="{GOLD}" transform="rotate(8 80 54)"/>'
            f'<rect x="6" y="88" width="88" height="6" fill="{INK}"/>')


def plane(c=MAIN):
    return (f'<path d="M50,6 C56,6 56,14 56,22 L56,40 L92,58 L92,66 L56,56 L56,78 L66,86 L66,92 L50,88 L34,92 L34,86 L44,78 L44,56 L8,66 L8,58 L44,40 L44,22 C44,14 44,6 50,6 Z" fill="{c}"/>')


def fire(c=RED):
    return (f'<path d="M50,6 C62,26 80,36 80,60 A30,30 0 0,1 20,60 C20,44 30,36 34,24 C40,34 42,40 46,42 C48,30 46,18 50,6 Z" fill="{c}"/>'
            f'<path d="M50,52 C58,62 64,68 62,78 A12,12 0 0,1 38,78 C36,70 44,62 50,52 Z" fill="{SUN}"/>')


def wave(c=WATER):
    return (f'<path d="M4,70 C20,40 40,20 62,24 C78,28 82,44 70,50 C62,54 56,46 60,40 C40,40 30,60 28,80 L4,80 Z" fill="{c}"/>'
            f'<path d="M4,86 Q18,80 32,86 T60,86 T96,86" fill="none" stroke="{c}" stroke-width="5"/>')


def car(c=MAIN):
    return (f'<path d="M10,62 L18,40 Q22,32 32,32 L68,32 Q78,32 82,40 L90,62 Z" fill="{c}"/><rect x="6" y="58" width="88" height="20" rx="6" fill="{c}"/>'
            f'<rect x="26" y="38" width="20" height="16" fill="#ffffff"/><rect x="54" y="38" width="20" height="16" fill="#ffffff"/>'
            f'<circle cx="28" cy="80" r="9" fill="{INK}"/><circle cx="72" cy="80" r="9" fill="{INK}"/>')


def map_(c=MAIN):
    return (f'<path d="M6,20 L34,10 L66,20 L94,10 L94,82 L66,92 L34,82 L6,92 Z" fill="#ffffff" stroke="{c}" stroke-width="4" stroke-linejoin="round"/>'
            f'<path d="M34,10 L34,82 M66,20 L66,92" stroke="{c}" stroke-width="3"/><path d="M14,60 Q30,40 48,54 T86,36" fill="none" stroke="{WARM}" stroke-width="4" stroke-dasharray="6 5"/>')


def layers(c=MAIN):
    return "".join(f'<path d="M50,{y} L92,{y+16} L50,{y+32} L8,{y+16} Z" fill="{col}" stroke="#ffffff" stroke-width="3"/>'
                   for y, col in ((50, c), (32, WATER), (14, PALE)))


def people(c=WARM):
    p = lambda x, s: (f'<circle cx="{x}" cy="{38 - s}" r="{12 + s/3}" fill="{c}"/><path d="M{x-20-s/2},{86} Q{x-20-s/2},{56 - s} {x},{56 - s} Q{x+20+s/2},{56 - s} {x+20+s/2},{86} Z" fill="{c}"/>')
    return p(30, 0).replace(c, "#f7a57d") + p(70, 0).replace(c, "#f7a57d") + p(50, 6)


def phone(c=MAIN):
    return (f'<rect x="28" y="6" width="44" height="88" rx="8" fill="{c}"/><rect x="33" y="16" width="34" height="62" fill="#ffffff"/>'
            f'<circle cx="50" cy="86" r="4" fill="#ffffff"/><path d="M38,60 L48,46 L56,54 L62,40" fill="none" stroke="{WARM}" stroke-width="4"/>')


def debris(c=GRAY):
    import random
    r = random.Random(3)
    return "".join(f'<rect x="{r.randint(6,86)}" y="{r.randint(6,86)}" width="{r.randint(4,12)}" height="{r.randint(3,8)}" fill="{c}" transform="rotate({r.randint(0,90)} 50 50)"/>' for _ in range(16))


def bolt(c=GOLD):
    return f'<path d="M58,4 L20,56 L46,56 L38,96 L80,40 L54,40 Z" fill="{c}"/>'


def star(c=GOLD):
    pts = " ".join(f"{50 + (40 if i % 2 == 0 else 17) * math.sin(math.pi * i / 5):.1f},{52 - (40 if i % 2 == 0 else 17) * math.cos(math.pi * i / 5):.1f}" for i in range(10))
    return f'<polygon points="{pts}" fill="{c}"/>'


def question(c=MAIN):
    return (f'<circle cx="50" cy="50" r="42" fill="{PALE}" stroke="{c}" stroke-width="4"/>'
            f'<path d="M36,38 A14,14 0 1,1 56,50 Q50,54 50,62" fill="none" stroke="{c}" stroke-width="8" stroke-linecap="round"/><circle cx="50" cy="76" r="5" fill="{c}"/>')


def thermo(c=RED):
    return (f'<rect x="40" y="6" width="20" height="62" rx="10" fill="#ffffff" stroke="{INK}" stroke-width="4"/>'
            f'<circle cx="50" cy="76" r="16" fill="{c}" stroke="{INK}" stroke-width="4"/><rect x="46" y="30" width="8" height="44" fill="{c}"/>')


def battery(c=GREEN):
    return (f'<rect x="10" y="28" width="74" height="44" rx="6" fill="#ffffff" stroke="{INK}" stroke-width="4"/><rect x="84" y="40" width="8" height="20" rx="2" fill="{INK}"/>'
            f'<rect x="16" y="34" width="20" height="32" fill="{c}"/><rect x="38" y="34" width="20" height="32" fill="{c}"/>')


def wrench(c=MAIN):
    return (f'<path d="M70,8 A22,22 0 0,0 52,40 L12,80 A8,8 0 0,0 22,90 L62,50 A22,22 0 0,0 94,30 L80,40 L66,34 L62,20 Z" fill="{c}"/>')


def shield(c=MAIN):
    return f'<path d="M50,6 L88,20 L84,56 Q78,82 50,94 Q22,82 16,56 L12,20 Z" fill="{c}"/><path d="M34,50 L46,62 L68,38" fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="round"/>'


def sound(c=MAIN):
    return (f'<path d="M10,38 L30,38 L54,16 L54,84 L30,62 L10,62 Z" fill="{c}"/>'
            f'<path d="M66,34 Q76,50 66,66 M76,24 Q92,50 76,76" fill="none" stroke="{c}" stroke-width="6" stroke-linecap="round"/>')


def shake(c=MAIN):
    return (f'<rect x="30" y="20" width="40" height="60" rx="6" fill="{c}"/>'
            f'<path d="M18,30 L10,40 L18,50 L10,60 L18,70 M82,30 L90,40 L82,50 L90,60 L82,70" fill="none" stroke="{WARM}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>')


def camera(c=MAIN):
    return (f'<rect x="8" y="26" width="84" height="56" rx="8" fill="{c}"/><rect x="30" y="16" width="30" height="14" rx="3" fill="{c}"/>'
            f'<circle cx="50" cy="54" r="19" fill="#ffffff"/><circle cx="50" cy="54" r="11" fill="{WATER}"/>')


def disk(c=MAIN):
    return (f'<ellipse cx="50" cy="22" rx="36" ry="12" fill="{PALE}" stroke="{c}" stroke-width="4"/>'
            f'<path d="M14,22 L14,78 A36,12 0 0,0 86,78 L86,22" fill="{PALE}" stroke="{c}" stroke-width="4"/>'
            f'<path d="M14,40 A36,12 0 0,0 86,40 M14,58 A36,12 0 0,0 86,58" fill="none" stroke="{c}" stroke-width="4"/>')


def signal(c=MAIN):
    return (f'<circle cx="50" cy="70" r="8" fill="{c}"/>'
            f'<path d="M30,52 A28,28 0 0,1 70,52 M18,40 A44,44 0 0,1 82,40 M6,28 A60,60 0 0,1 94,28" fill="none" stroke="{c}" stroke-width="6" stroke-linecap="round"/>')


def leaf2(c=GREEN):
    return f'<path d="M14,86 C14,40 40,14 88,12 C86,60 60,86 14,86 Z" fill="{c}"/><path d="M14,86 L64,36" stroke="#ffffff" stroke-width="4"/>'


EXTRA = {"rocket": rocket, "antenna": antenna, "document": document, "law": law, "ship": ship, "factory": factory,
         "globe": globe, "chart": chart, "gear": gear, "handshake": handshake, "clock": clock, "computer": computer,
         "lock": lock, "pin": pin, "yen": yen, "books": books, "plane": plane, "fire": fire, "wave": wave, "car": car,
         "map": map_, "layers": layers, "people": people, "phone": phone, "debris": debris, "bolt": bolt, "star": star,
         "question": question, "thermo": thermo, "battery": battery, "wrench": wrench, "shield": shield,
         "sound": sound, "shake": shake, "camera": camera, "disk": disk, "signal": signal, "leaf2": leaf2}
SKY = {"satellite", "sun", "moon", "cloud", "rain", "drone", "plane", "rocket", "star"}


def icon(name, cx, cy, size, color=None):
    if name in EXTRA:
        return g(cx, cy, size, EXTRA[name](color) if color else EXTRA[name]())
    I = base_icons()
    return I.icon(name, cx, cy, size, color) if color else I.icon(name, cx, cy, size)


# ---- 文字 ----
def units(s):
    return sum(0.56 if ord(ch) < 0x2E80 and ch not in "（）「」、。・" else 1.0 for ch in s)


def wrap(s, max_units):
    """折り返し。英数字のつながり（10m、Sentinel-2 など）の途中では切らない。、。）は行頭に置かない"""
    import re as _re
    out = []
    for para in str(s).split("\n"):
        toks = _re.findall(r"[A-Za-z0-9.,%+\-~〜/:]+|.", para)
        line, u = "", 0.0
        for tk in toks:
            cu = units(tk)
            if u + cu > max_units and line:
                if tk in "、。）」・":
                    line += tk; out.append(line); line, u = "", 0.0; continue
                out.append(line); line, u = "", 0.0
            line += tk; u += cu
        if line:
            out.append(line)
    return out or [""]


def text(x, y, lines, size=18, fill=INK, w=400, anchor="start", lh=1.32):
    if isinstance(lines, str):
        lines = [lines]
    sp = "".join(f'<tspan x="{x:.1f}" dy="{0 if i == 0 else size * lh:.1f}">{escape(l)}</tspan>' for i, l in enumerate(lines))
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="{w}" fill="{fill}" text-anchor="{anchor}">{sp}</text>'


def svg(h, title, body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {h:.0f}" width="{W}" height="{h:.0f}" font-family="{FONT}" role="img">'
            f'<title>{escape(title)}</title><defs>'
            f'<marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker>'
            f'<radialGradient id="earth" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#7fb2e8"/><stop offset="1" stop-color="#2f5d94"/></radialGradient>'
            f'</defs><rect width="{W}" height="{h:.0f}" rx="14" fill="#ffffff" stroke="{PALE}" stroke-width="2"/>{body}</svg>\n')


def head(spec, y=24):
    """図の見出し（title）と小さな説明（sub）。戻り値は (svg, 次の y)"""
    out = []
    if spec.get("title"):
        ls = wrap(spec["title"], 26)
        out.append(text(24, y + 22, ls, 23, DEEP, 700))
        y += 22 + (len(ls) - 1) * 30 + 12
    if spec.get("sub"):
        ls = wrap(spec["sub"], 32)
        out.append(text(24, y + 18, ls, 17, GRAY))
        y += 18 + (len(ls) - 1) * 23 + 10
    return "".join(out), (y + 8 if out else y)


def foot(spec, y):
    out = []
    for key, col, w in (("note", INK, 700), ("source", GRAY, 400)):
        if spec.get(key):
            s = spec[key] if key == "note" else "出どころ：" + spec[key]
            ls = wrap(s, 33 if key == "note" else 37)
            out.append(text(24, y + 20, ls, 18 if key == "note" else 16, col, w))
            y += 20 + (len(ls) - 1) * 24 + 10
    return "".join(out), y


def role(r):
    return ROLE.get(r or "satellite", ROLE["satellite"])


def badge_icon(name, cx, cy, r, rl, num=None):
    c, p, d = role(rl)
    out = f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{p}" stroke="{c}" stroke-width="3"/>'
    if name:
        out += icon(name, cx, cy, r * 1.25)
    else:
        num = 1 if num is None else num
        out += text(cx, cy + r * 0.36, str(num), r * 0.95, c, 800, "middle")
    return out


# ---- 型 ----
def art_icons(spec):
    """絵つきカード。items: [{title, text, icon, role}]。columns: 1|2（既定は4つ以上なら2）"""
    items = spec["items"]
    cols = spec.get("columns", 2 if len(items) >= 4 or len(items) == 2 else 1)
    cols = min(cols, 2)
    top, y = head(spec)
    out = [top]
    gap = 14
    cw = (W - 48 - gap * (cols - 1)) / cols
    rows = [items[i:i + cols] for i in range(0, len(items), cols)]
    for row in rows:
        laid = []
        for it in row:
            if cols == 1:
                tl = wrap(it.get("title", ""), (cw - 120) / 21)
                xl = wrap(it.get("text", ""), (cw - 120) / 18) if it.get("text") else []
                h = max(96, 24 + len(tl) * 28 + len(xl) * 24 + 18)
            else:
                tl = wrap(it.get("title", ""), (cw - 28) / 21)
                xl = wrap(it.get("text", ""), (cw - 28) / 18) if it.get("text") else []
                h = 104 + len(tl) * 28 + len(xl) * 24 + 16
            laid.append((it, tl, xl, h))
        rh = max(h for *_, h in laid)
        for k, (it, tl, xl, _) in enumerate(laid):
            x = 24 + k * (cw + gap)
            c, p, d = role(it.get("role"))
            out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{cw:.1f}" height="{rh:.1f}" rx="14" fill="{p}"/>')
            if cols == 1:
                out.append(badge_icon(it.get("icon"), x + 52, y + rh / 2, 36, it.get("role"), it.get("num", items.index(it) + 1)))
                ty = y + rh / 2 - (len(tl) * 28 + len(xl) * 24) / 2 + 20
                out.append(text(x + 104, ty, tl, 21, d, 700, lh=1.33))
                if xl:
                    out.append(text(x + 104, ty + len(tl) * 28 + 2, xl, 18, INK))
            else:
                out.append(badge_icon(it.get("icon"), x + cw / 2, y + 50, 36, it.get("role"), it.get("num", items.index(it) + 1)))
                out.append(text(x + cw / 2, y + 120, tl, 21, d, 700, "middle"))
                if xl:
                    out.append(text(x + cw / 2, y + 120 + len(tl) * 28 + 2, xl, 18, INK, 400, "middle"))
        y += rh + gap
    f, y = foot(spec, y + 4)
    return svg(y + 14, spec.get("alt", ""), "".join(out) + f)


def art_road(spec):
    """道のり：縦に曲がりくねる道に、駅（絵と文字）を置く。steps: [{title, text, icon, role}]"""
    steps = spec["steps"]
    top, y = head(spec)
    out = [top]
    pts = []
    for i, s in enumerate(steps):
        tl = wrap(s.get("title", ""), 20)
        xl = wrap(s.get("text", ""), 23) if s.get("text") else []
        h = max(112, 30 + len(tl) * 28 + len(xl) * 24 + 20)
        side = i % 2
        cx = 96 if side == 0 else W - 96
        pts.append((cx, y + h / 2, s, tl, xl, h, side))
        y += h + 10
    # 道
    d = f"M{pts[0][0]},{pts[0][1]}"
    for a, b in zip(pts, pts[1:]):
        my = (a[1] + b[1]) / 2
        d += f" C{a[0]},{my} {b[0]},{my} {b[0]},{b[1]}"
    out.append(f'<path d="{d}" fill="none" stroke="#d8dfe7" stroke-width="26" stroke-linecap="round"/>')
    out.append(f'<path d="{d}" fill="none" stroke="#ffffff" stroke-width="3" stroke-dasharray="12 10"/>')
    for i, (cx, cy, s, tl, xl, h, side) in enumerate(pts):
        c, p, dd = role(s.get("role"))
        out.append(badge_icon(s.get("icon"), cx, cy, 44, s.get("role"), None if s.get("icon") else i + 1))
        out.append(f'<circle cx="{cx + (30 if side == 0 else -30)}" cy="{cy - 34}" r="14" fill="{c}"/>' + text(cx + (30 if side == 0 else -30), cy - 28, str(i + 1), 17, "#ffffff", 700, "middle"))
        tx = 166 if side == 0 else W - 166
        an = "start" if side == 0 else "end"
        ty = cy - (len(tl) * 28 + len(xl) * 24) / 2 + 20
        out.append(text(tx, ty, tl, 21, dd, 700, an))
        if xl:
            out.append(text(tx, ty + len(tl) * 28 + 2, xl, 18, INK, 400, an))
    f, y = foot(spec, y + 4)
    return svg(y + 14, spec.get("alt", ""), "".join(out) + f)


def art_timeline(spec):
    """年表：縦の線に、年（大きく）と出来事。steps: [{title=年, text, icon, role}]"""
    steps = spec["steps"]
    top, y = head(spec)
    out = [top]
    mu = min(max(units(s.get("title", "")) for s in steps), 8)
    yfs = 22 if mu <= 5.5 else 19
    x0 = 24 + mu * yfs * 1.02 + 34
    y_start = y
    rows = []
    for s in steps:
        xl = wrap(s.get("text", ""), (W - x0 - 130) / 18)
        h = max(86, len(xl) * 25 + 34)
        rows.append((y, h, s, xl))
        y += h
    out.append(f'<line x1="{x0}" y1="{y_start + 20}" x2="{x0}" y2="{y - 20}" stroke="{PALE}" stroke-width="8" stroke-linecap="round"/>')
    for (ry, h, s, xl) in rows:
        c, p, d = role(s.get("role"))
        cy = ry + h / 2
        yl = wrap(s.get("title", ""), 8.2)
        out.append(text(x0 - 24, cy - (len(yl) - 1) * 12 + 8, yl, yfs, d, 800, "end", lh=1.15))
        out.append(f'<circle cx="{x0}" cy="{cy}" r="11" fill="{c}" stroke="#ffffff" stroke-width="4"/>')
        if s.get("icon"):
            out.append(badge_icon(s["icon"], x0 + 52, cy, 28, s.get("role")))
            tx = x0 + 94
        else:
            tx = x0 + 30
        out.append(text(tx, cy - (len(xl) - 1) * 12.5 + 7, xl, 18, INK, 400))
    f, y = foot(spec, y + 6)
    return svg(y + 14, spec.get("alt", ""), "".join(out) + f)


def art_cycle(spec):
    """まわる図：円の上に節を置き、矢印でつなぐ。center: 真ん中の言葉。steps: [{title, text, icon, role}]"""
    steps = spec["steps"]
    n = len(steps)
    top, y = head(spec)
    R = 140 if n <= 4 else 150
    cx, cy = W / 2, y + R + 80
    out = [top, f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="{PALE}" stroke-width="14"/>']
    for i in range(n):
        a0 = -90 + 360 * i / n + 20
        a1 = -90 + 360 * (i + 1) / n - 20
        r0, r1 = math.radians(a0), math.radians(a1)
        out.append(f'<path d="M{cx + R*math.cos(r0):.1f},{cy + R*math.sin(r0):.1f} A{R},{R} 0 0,1 {cx + R*math.cos(r1):.1f},{cy + R*math.sin(r1):.1f}" fill="none" stroke="{MAIN}" stroke-width="5" marker-end="url(#ah)"/>')
    if spec.get("center"):
        cl = wrap(spec["center"], 6)
        out.append(text(cx, cy - (len(cl) - 1) * 14 + 8, cl, 22, DEEP, 800, "middle"))
    for i, s in enumerate(steps):
        a = math.radians(-90 + 360 * i / n)
        x, yy = cx + R * math.cos(a), cy + R * math.sin(a)
        out.append(badge_icon(s.get("icon"), x, yy, 38, s.get("role"), None if s.get("icon") else i + 1))
        side = abs(math.cos(a)) > 0.6
        tl = wrap(s.get("title", ""), 6 if side else 9)
        xl = wrap(s.get("text", ""), 7 if side else 11) if s.get("text") else []
        if side:   # 左右の節は外側に
            an = "start" if math.cos(a) > 0 else "end"
            tx = x + (46 if math.cos(a) > 0 else -46)
            ty = yy - (len(tl) * 26 + len(xl) * 23) / 2 + 18
        elif math.sin(a) < 0:   # 上の節は上に
            an, tx = "middle", x
            ty = yy - 50 - (len(tl) - 1) * 26 - len(xl) * 23
        else:
            an, tx = "middle", x
            ty = yy + 64
        out.append(text(tx, ty, tl, 20, role(s.get("role"))[2], 700, an))
        if xl:
            out.append(text(tx, ty + len(tl) * 26, xl, 17, INK, 400, an))
    y = cy + R + 130
    f, y = foot(spec, y)
    return svg(y + 14, spec.get("alt", ""), "".join(out) + f)


def fmt(v):
    if isinstance(v, (int, float)):
        return f"{v:,.0f}" if float(v).is_integer() else f"{v:,}"
    return str(v)


def numw(v, size):
    """大きな数字の幅（px のおよそ）"""
    return sum(size * (0.6 if ch.isdigit() or ch.isascii() and ch.isalpha() else 0.3 if ch in ",.~〜" else 1.0) for ch in v)


def art_bignum(spec):
    """大きな数字。items: [{value, unit, label, icon, role}]。2つまでは横に、3つからは縦に並べる"""
    items = spec["items"]
    top, y = head(spec)
    out = [top]
    if len(items) <= 2:
        cw = (W - 48 - 14 * (len(items) - 1)) / len(items)
        hs = []
        for it in items:
            ll = wrap(it.get("label", ""), (cw - 30) / 18)
            hs.append(ll)
        h = 160 + max(len(l) for l in hs) * 24 + (60 if any(i.get("icon") for i in items) else 0)
        for k, (it, ll) in enumerate(zip(items, hs)):
            x = 24 + k * (cw + 14)
            c, p, d = role(it.get("role"))
            out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{cw:.1f}" height="{h}" rx="16" fill="{p}"/>')
            yy = y + 16
            if it.get("icon"):
                out.append(icon(it["icon"], x + cw / 2, yy + 30, 56))
                yy += 60
            v, u = fmt(it["value"]), it.get("unit", "")
            size = min(64, (cw - 36 - units(u) * 24) / max(numw(v, 1), 0.1))
            out.append(f'<text x="{x + cw/2:.1f}" y="{yy + 72:.1f}" text-anchor="middle" fill="{d}"><tspan font-size="{size}" font-weight="800">{escape(v)}</tspan><tspan font-size="24" font-weight="700" dx="4">{escape(u)}</tspan></text>')
            out.append(text(x + cw / 2, yy + 112, ll, 18, INK, 700, "middle"))
        y += h + 12
    else:
        for it in items:
            c, p, d = role(it.get("role"))
            ll = wrap(it.get("label", ""), 18)
            h = max(96, len(ll) * 24 + 40)
            out.append(f'<rect x="24" y="{y:.1f}" width="{W-48}" height="{h}" rx="14" fill="{p}"/>')
            x = 40
            if it.get("icon"):
                out.append(icon(it["icon"], 72, y + h / 2, 52))
                x = 112
            v, u = fmt(it["value"]), it.get("unit", "")
            out.append(f'<text x="{x}" y="{y + h/2 + 16:.1f}" fill="{d}"><tspan font-size="44" font-weight="800">{escape(v)}</tspan><tspan font-size="21" font-weight="700" dx="3">{escape(u)}</tspan></text>')
            lx = 40 + (72 if any(i.get("icon") for i in items) else 0) + max(numw(fmt(i["value"]), 44) + units(i.get("unit", "")) * 22 for i in items) + 28
            ll = wrap(it.get("label", ""), (W - 40 - lx) / 18)
            out.append(text(lx, y + h / 2 - (len(ll) - 1) * 12 + 7, ll, 18, INK, 700))
            nums = [i["value"] for i in items if isinstance(i["value"], (int, float))]
            if len(nums) == len(items) and max(nums) > 0 and spec.get("bars", True):
                bw = (W - 64) * it["value"] / max(nums)
                out.append(f'<rect x="32" y="{y + h - 12:.1f}" width="{bw:.1f}" height="6" rx="3" fill="{c}"/>')
            y += h + 10
    f, y = foot(spec, y + 4)
    return svg(y + 14, spec.get("alt", ""), "".join(out) + f)


def art_layers(spec):
    """層：下から積み上がる帯。shape: pyramid|stack。items は上から順。[{title, text, icon, role}]"""
    items = spec["items"]
    n = len(items)
    top, y = head(spec)
    out = [top]
    pyramid = spec.get("shape", "stack") == "pyramid"
    for i, it in enumerate(items):
        c, p, d = role(it.get("role"))
        tl = wrap(it.get("title", ""), 16)
        xl = wrap(it.get("text", ""), 24) if it.get("text") else []
        h = max(78, 22 + len(tl) * 27 + len(xl) * 23 + 14)
        inset = (n - 1 - i) * 0 if not pyramid else (n - 1 - i) * 0
        if pyramid:
            wtop = 260 + 300 * i / max(n - 1, 1)
            wbot = 260 + 300 * (i + 1) / max(n, 1) if i < n - 1 else W - 48
            wbot = 260 + 300 * (i + 1) / max(n - 1, 1) if i < n - 1 else W - 48
            wtop = min(wtop, W - 48)
            wbot = min(wbot, W - 48)
            xs, xe = (W - wtop) / 2, (W + wtop) / 2
            xbs, xbe = (W - wbot) / 2, (W + wbot) / 2
            out.append(f'<polygon points="{xs:.1f},{y:.1f} {xe:.1f},{y:.1f} {xbe:.1f},{y+h:.1f} {xbs:.1f},{y+h:.1f}" fill="{p}" stroke="{c}" stroke-width="2.5"/>')
            out.append(text(W / 2, y + h / 2 - (len(tl) * 27 + len(xl) * 23) / 2 + 22, tl, 21, d, 700, "middle"))
            if xl:
                out.append(text(W / 2, y + h / 2 - (len(tl) * 27 + len(xl) * 23) / 2 + 22 + len(tl) * 27, xl, 18, INK, 400, "middle"))
        else:
            off = i * 0
            out.append(f'<rect x="{24+off}" y="{y:.1f}" width="{W-48-2*off}" height="{h}" rx="10" fill="{p}" stroke="{c}" stroke-width="2.5"/>')
            x = 40
            if it.get("icon"):
                out.append(badge_icon(it["icon"], 70, y + h / 2, 28, it.get("role")))
                x = 112
            ty = y + h / 2 - (len(tl) * 27 + len(xl) * 23) / 2 + 20
            out.append(text(x, ty, tl, 21, d, 700))
            if xl:
                out.append(text(x, ty + len(tl) * 27, xl, 18, INK))
        y += h + (4 if pyramid else 8)
    if spec.get("axis"):
        out.append(f'<line x1="{W-14}" y1="{y-8}" x2="{W-14}" y2="{top and 70}" stroke="{GRAY}" stroke-width="3" marker-end="url(#ah)"/>')
    f, y = foot(spec, y + 6)
    return svg(y + 14, spec.get("alt", ""), "".join(out) + f)


def scene(x, y, w, h, sc, clip_id):
    """小さな場面の絵。sc: {sky: day|night|plain, ground: grass|sand|water|city|none, icons: [名前...], x: 印}"""
    sky = sc.get("sky", "day")
    night = sky == "night"
    bg = {"day": "#dcebf8", "night": "#14233a", "plain": "#f3f6fa"}.get(sky, sky)
    out = [f'<clipPath id="{clip_id}"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12"/></clipPath>',
           f'<g clip-path="url(#{clip_id})"><rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{bg}"/>']
    if night:
        for i in range(14):
            out.append(f'<circle cx="{x + (i*53 % w):.0f}" cy="{y + 8 + (i*37 % (h*0.5)):.0f}" r="1.8" fill="#ffffff" opacity="0.8"/>')
    gr = sc.get("ground", "grass")
    gy = y + h * 0.72
    if gr != "none":
        gc = {"grass": "#bfe0a8", "sand": "#e6d4b0", "water": "#7fb2e8", "city": "#d5dbe3"}.get(gr, gr)
        if night:
            gc = "#2c3d2a" if gr == "grass" else "#2a3646"
        out.append(f'<rect x="{x}" y="{gy:.1f}" width="{w}" height="{h - (gy - y):.1f}" fill="{gc}"/>')
    icons = sc.get("icons", [])
    skyi = [i for i in icons if i in SKY]
    gnd = [i for i in icons if i not in SKY]
    if gr == "none" and sky == "plain":   # 地面の物がない話は、絵を大きく横に並べる
        for k, name in enumerate(icons):
            out.append(icon(name, x + w * (k + 1) / (len(icons) + 1), y + h * 0.5, min(80, h * 0.5, w / (len(icons) + 1) * 0.92)))
        icons, skyi, gnd = [], [], []
    for k, name in enumerate(skyi):
        out.append(icon(name, x + w * (k + 1) / (len(skyi) + 1), y + h * 0.28, min(64, h * 0.34)))
    for k, name in enumerate(gnd):
        out.append(icon(name, x + w * (k + 1) / (len(gnd) + 1), gy - (min(56, h * 0.3) * 0.38 if gr != "none" else -h * 0.0), min(56, h * 0.3)))
    if sc.get("beam"):   # 衛星から地面へ
        sx = x + w * (1) / (len(skyi) + 1) if skyi else x + w / 2
        out.append(f'<line x1="{sx:.1f}" y1="{y + h*0.4:.1f}" x2="{sx + w*0.08:.1f}" y2="{gy - 4:.1f}" stroke="{sc.get("beam_color", WARM)}" stroke-width="4" stroke-dasharray="8 6" marker-end="url(#ah)"/>')
    if sc.get("mark"):
        mk = sc["mark"]
        out.append(f'<circle cx="{x + w - 30}" cy="{y + 30}" r="20" fill="#ffffff"/>' +
                   text(x + w - 30, y + 40, "✓" if mk == "ok" else "✕", 26, GREEN if mk == "ok" else RED, 800, "middle"))
    out.append("</g>")
    return "".join(out)


def art_vs(spec):
    """場面の絵で比べる。panels: [{title, items:[...], scene:{...}, role}]。link: vs|→|＋"""
    panels = spec["panels"]
    n = len(panels)
    top, y = head(spec)
    out = [top]
    gap = 16
    pw = (W - 48 - gap * (n - 1)) / n
    sh = spec.get("scene_height", 170)
    laid = [[wrap(i, (pw - 34) / 18) for i in p.get("items", [])] for p in panels]
    bh = max(sum(len(l) * 24 + 8 for l in ls) for ls in laid) if laid else 0
    for k, (p, ls) in enumerate(zip(panels, laid)):
        x = 24 + k * (pw + gap)
        c, pl, d = role(p.get("role"))
        out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{pw:.1f}" height="{sh + 56 + bh + 18:.1f}" rx="14" fill="{pl}"/>')
        out.append(scene(x, y, pw, sh, p.get("scene", {}), f'c-{spec.get("id","x")}-{k}'))
        tl = wrap(p.get("title", ""), (pw - 20) / 21 - 1)
        small = len(tl) > 1
        if small:
            tl = wrap(p.get("title", ""), (pw - 16) / 17 - 1.5)
        out.append(f'<rect x="{x:.1f}" y="{y + sh:.1f}" width="{pw:.1f}" height="46" fill="{c}"/>')
        if len(tl) == 1:
            out.append(text(x + pw / 2, y + sh + 30, tl[0], 17 if small else 21, "#ffffff", 700, "middle"))
        else:
            out.append(text(x + pw / 2, y + sh + 20, tl[:2], 16, "#ffffff", 700, "middle", lh=1.2))
        yy = y + sh + 56 + 18
        for l in ls:
            out.append(f'<circle cx="{x + 16:.1f}" cy="{yy - 6:.1f}" r="4.5" fill="{c}"/>')
            out.append(text(x + 28, yy, l, 18, INK))
            yy += len(l) * 24 + 8
    if spec.get("link") and n == 2:
        mx, my = 24 + pw + gap / 2, y + sh / 2
        out.append(f'<circle cx="{mx}" cy="{my}" r="24" fill="#ffffff" stroke="{DEEP}" stroke-width="2.5"/>' + text(mx, my + 8, spec["link"], 20, DEEP, 800, "middle"))
    y += sh + 56 + bh + 18 + 14
    f, y = foot(spec, y)
    return svg(y + 14, spec.get("alt", ""), "".join(out) + f)


def art_bar(spec):
    """棒グラフ（大きな文字）。items: [{label, value, muted}]、unit、source"""
    items = spec["items"]
    top, y = head(spec)
    out = [top]
    if spec.get("unit"):
        out.append(text(24, y + 16, "単位：" + spec["unit"], 16, GRAY)); y += 30
    vmax = max(i["value"] for i in items) or 1
    for it in items:
        c = GRAY if it.get("muted") else MAIN
        ll = wrap(it["label"], 30)
        out.append(text(24, y + 20, ll, 18, INK, 700))
        y += 20 + (len(ll) - 1) * 24 + 10
        v = fmt(it["value"])
        vw = numw(v, 22) + 10
        bw = max(6, (W - 48 - vw - 10) * it["value"] / vmax)
        out.append(f'<rect x="24" y="{y:.1f}" width="{bw:.1f}" height="26" rx="6" fill="{c}"/>')
        out.append(text(24 + bw + 10, y + 21, v, 22, DEEP if not it.get("muted") else GRAY, 800))
        y += 26 + 16
    f, y = foot(spec, y + 2)
    return svg(y + 14, spec.get("alt", ""), "".join(out) + f)


def art_range(spec):
    """幅のある数（〜）。items: [{label, low, high}]、unit、source"""
    items = spec["items"]
    top, y = head(spec)
    out = [top]
    if spec.get("unit"):
        out.append(text(24, y + 16, "単位：" + spec["unit"], 16, GRAY)); y += 30
    vmax = max(i.get("high", i["low"]) for i in items) or 1
    span = W - 48 - 130
    for it in items:
        ll = wrap(it["label"], 30)
        out.append(text(24, y + 20, ll, 18, INK, 700))
        y += 20 + (len(ll) - 1) * 24 + 10
        hi = it.get("high", it["low"])
        x1, x2 = 24 + span * it["low"] / vmax, 24 + span * hi / vmax
        out.append(f'<rect x="24" y="{y+9:.1f}" width="{span}" height="8" rx="4" fill="{PALE}"/>')
        out.append(f'<rect x="{x1:.1f}" y="{y:.1f}" width="{max(x2-x1, 12):.1f}" height="26" rx="13" fill="{MAIN}"/>')
        lab = it.get("note") or (f'{fmt(it["low"])}〜{fmt(hi)}' if "high" in it else fmt(it["low"]))
        out.append(text(max(x2, x1 + 12) + 10, y + 21, lab, 22, DEEP, 800))
        y += 26 + 16
    f, y = foot(spec, y + 2)
    return svg(y + 14, spec.get("alt", ""), "".join(out) + f)


def art_scale(spec):
    """物差し：左右の端の言葉と、その上の位置。items: [{title, text}]（左から順）"""
    items = spec["items"]
    top, y = head(spec)
    out = [top]
    n = len(items)
    out.append(f'<defs><linearGradient id="sg" x1="0" x2="1"><stop offset="0" stop-color="{MAIN}"/><stop offset="1" stop-color="{WARM}"/></linearGradient></defs>')
    out.append(text(24, y + 20, spec.get("left", ""), 19, MAIN, 700))
    out.append(text(W - 24, y + 20, spec.get("right", ""), 19, WARM_DEEP, 700, "end"))
    y += 36
    out.append(f'<rect x="24" y="{y}" width="{W-48}" height="14" rx="7" fill="url(#sg)"/>')
    colw = (W - 48) / n
    mh = 0
    for i, it in enumerate(items):
        cx = 24 + colw * (i + 0.5)
        out.append(f'<circle cx="{cx:.1f}" cy="{y+7}" r="13" fill="#ffffff" stroke="{DEEP}" stroke-width="3"/>')
        tl = wrap(it.get("title", ""), colw / 20 - 1.2)
        xl = wrap(it.get("text", ""), colw / 17 - 1.6) if it.get("text") else []
        out.append(text(cx, y + 52, tl, 20, DEEP, 700, "middle"))
        if xl:
            out.append(text(cx, y + 52 + len(tl) * 26, xl, 17, INK, 400, "middle"))
        mh = max(mh, 52 + len(tl) * 26 + len(xl) * 23)
    y += mh + 10
    f, y = foot(spec, y)
    return svg(y + 14, spec.get("alt", ""), "".join(out) + f)


# ---- コマ割り（2026-12-10。標準の図解。決まりは docs/figure-standard.md） ----
KSEA, KSEA2, KLAND, KCREAM, KNIGHT = "#cfe3f5", "#a9cbea", "#efe6d2", "#fbf6ec", "#1f3c5e"
KOMA_BG = {"sea": KSEA, "sky": "#f4f8fc", "land": KLAND, "cream": KCREAM, "night": KNIGHT, "plain": "#f3f6fa"}


def k_ship(x, y, s=1.0, col=DEEP):
    return (f'<g transform="translate({x:.1f},{y:.1f}) scale({s})"><path d="M-26,0 L28,0 L20,11 L-20,11 z" fill="{col}"/>'
            f'<rect x="-14" y="-12" width="20" height="12" rx="2" fill="#fff" stroke="{col}" stroke-width="2.5"/><rect x="-6" y="-20" width="6" height="8" fill="{col}"/></g>')


def k_patrol(x, y, s=1.0):
    return (f'<g transform="translate({x:.1f},{y:.1f}) scale({s})"><path d="M-30,0 L32,0 L24,13 L-24,13 z" fill="#ffffff" stroke="{DEEP}" stroke-width="2.5"/>'
            f'<path d="M-30,5 L30,5" stroke="{WARM}" stroke-width="4"/>'
            f'<path d="M-16,0 L-16,-14 L10,-14 L16,0 z" fill="#fff" stroke="{DEEP}" stroke-width="2.5"/><rect x="-10" y="-10" width="16" height="5" fill="{MAIN}"/>'
            f'<line x1="-4" y1="-14" x2="-4" y2="-26" stroke="{DEEP}" stroke-width="2.5"/><circle cx="-4" cy="-27" r="3" fill="{WARM}"/></g>')


def k_notebook(x, y, s=1.0):
    return (f'<g transform="translate({x:.1f},{y:.1f}) scale({s})">'
            f'<rect x="-34" y="-26" width="68" height="52" rx="4" fill="#fff" stroke="{DEEP}" stroke-width="2.5"/>'
            f'<line x1="0" y1="-26" x2="0" y2="26" stroke="{DEEP}" stroke-width="2"/>'
            f'<path d="M-28,-14 h22 M-28,-4 h22 M-28,6 h16" stroke="{GRAY}" stroke-width="2.5"/>'
            f'<path d="M6,10 Q14,-16 28,-8" fill="none" stroke="{WARM}" stroke-width="3" stroke-dasharray="4 3"/>'
            f'<g transform="translate(26,4) rotate(40)"><rect x="-4" y="-26" width="8" height="30" fill="{WARM}"/><path d="M-4,4 L4,4 L0,12 z" fill="{DEEP}"/></g></g>')


def k_clock(x, y, r=14, col=DEEP):
    return (f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="#fff" stroke="{col}" stroke-width="2.5"/>'
            f'<path d="M{x:.1f},{y-r*0.6:.1f} L{x:.1f},{y:.1f} L{x+r*0.5:.1f},{y+r*0.2:.1f}" stroke="{col}" stroke-width="2.5" fill="none" stroke-linecap="round"/>')


def k_hatch(pid):
    return (f'<defs><pattern id="{pid}" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
            f'<rect width="10" height="10" fill="{WARM_PALE}" fill-opacity="0.75"/><line x1="0" y1="0" x2="0" y2="10" stroke="{WARM}" stroke-width="3" stroke-opacity="0.45"/></pattern></defs>')


def k_label(x, y, s, fill, halo, anchor="middle", size=17):
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="800" fill="{fill}" text-anchor="{anchor}" '
            f'stroke="{halo}" stroke-width="5" stroke-linejoin="round" paint-order="stroke">{escape(s)}</text>')


# コマの中の絵（x, y, w, h はコマの絵の範囲。it は items の1つ。mark はコマの中の印の言葉）
def kp_gap(x, y, w, h, it, pid):
    """地図の手薄な所：左に陸、いつもの見回りの点線、右に斜線の空白"""
    out = [k_hatch(pid + "h"), f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{KSEA}"/>',
           f'<path d="M{x},{y} L{x+w*0.28:.1f},{y} Q{x+w*0.38:.1f},{y+h*0.4:.1f} {x+w*0.24:.1f},{y+h*0.62:.1f} Q{x+w*0.16:.1f},{y+h*0.8:.1f} {x+w*0.28:.1f},{y+h} L{x},{y+h} z" fill="{KLAND}"/>',
           f'<path d="M{x+w*0.3:.1f},{y+h*0.25:.1f} Q{x+w*0.55:.1f},{y+h*0.1:.1f} {x+w*0.62:.1f},{y+h*0.35:.1f} Q{x+w*0.66:.1f},{y+h*0.62:.1f} {x+w*0.36:.1f},{y+h*0.7:.1f}" fill="none" stroke="{WARM_DEEP}" stroke-width="2.5" stroke-dasharray="3 7" stroke-linecap="round"/>',
           f'<ellipse cx="{x+w*0.76:.1f}" cy="{y+h*0.55:.1f}" rx="{w*0.18:.1f}" ry="{h*0.24:.1f}" fill="url(#{pid}h)" stroke="{WARM}" stroke-width="3" stroke-dasharray="8 6"/>']
    if it.get("mark"):
        out.append(k_label(x + w * 0.76, y + h * 0.92, it["mark"], WARM_DEEP, KSEA))
    return "".join(out)


def kp_measure(x, y, w, h, it, pid):
    """大きさ比べ：大きい船と小さい船に物差し"""
    bx, sx, gy = x + w * 0.32, x + w * 0.76, y + h * 0.66
    bar = lambda x1, x2: (f'<path d="M{x1:.1f},{gy+22:.1f} L{x2:.1f},{gy+22:.1f} M{x1:.1f},{gy+14:.1f} L{x1:.1f},{gy+30:.1f} M{x2:.1f},{gy+14:.1f} L{x2:.1f},{gy+30:.1f}" stroke="{WARM}" stroke-width="3"/>')
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#f4f8fc"/>', k_ship(bx, gy, 1.5), k_ship(sx, gy + 6, 0.7),
           bar(bx - 40, bx + 42), bar(sx - 18, sx + 20)]
    if it.get("mark"):
        out.append(k_label(x + w * 0.5, y + h * 0.2, it["mark"], WARM_DEEP, "#f4f8fc"))
    return "".join(out)


def kp_match(x, y, w, h, it, pid):
    """画像の点と、位置の信号の照らし合わせ：信号のない点を丸で囲む"""
    cx, cy = x + w / 2, y + h * 0.5
    dots = [(-0.34, -0.14), (-0.08, -0.3), (0.22, -0.2), (0.36, 0.1), (-0.2, 0.16), (0.06, -0.02)]
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{KNIGHT}"/>']
    for i, (dx, dy) in enumerate(dots):
        px, py = cx + dx * w, cy + dy * h
        out.append(f'<circle cx="{px:.1f}" cy="{py:.1f}" r="5" fill="#ffffff"/>')
        if i != 5:
            out.append(f'<rect x="{px-11:.1f}" y="{py-11:.1f}" width="22" height="22" fill="none" stroke="#9cc3ee" stroke-width="2.5"/>')
    px, py = cx + dots[5][0] * w, cy + dots[5][1] * h
    out.append(f'<circle cx="{px:.1f}" cy="{py:.1f}" r="20" fill="none" stroke="{WARM}" stroke-width="4"/>')
    if it.get("mark"):
        out.append(k_label(px, py + 44, it["mark"], "#ffd3bf", KNIGHT))
    if it.get("key"):
        out.append(text(x + 12, y + h - 12, "□ " + it["key"], 15, "#c7dcf3", 700))
    return "".join(out)


def kp_go(x, y, w, h, it, pid):
    """確かめに行く：船（人）から、丸で囲んだ相手へ点線の矢印"""
    gy = y + h * 0.66
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{KSEA}"/>',
           f'<rect x="{x}" y="{gy:.1f}" width="{w}" height="{h-(gy-y):.1f}" fill="{KSEA2}" opacity="0.5"/>',
           k_patrol(x + w * 0.2, gy, 1.2),
           f'<path d="M{x+w*0.34:.1f},{gy-14:.1f} Q{x+w*0.55:.1f},{gy-h*0.42:.1f} {x+w*0.74:.1f},{gy-18:.1f}" fill="none" stroke="{WARM}" stroke-width="4" stroke-dasharray="10 7" marker-end="url(#ah)"/>',
           k_ship(x + w * 0.84, gy, 0.9), f'<circle cx="{x+w*0.84:.1f}" cy="{gy-4:.1f}" r="30" fill="none" stroke="{WARM}" stroke-width="3"/>']
    if it.get("mark"):
        out.append(k_label(x + w * 0.54, y + h * 0.17, it["mark"], DEEP, KSEA))
    return "".join(out)


def kp_log(x, y, w, h, it, pid):
    """記録して見直す：ノートと時計"""
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{KCREAM}"/>',
           k_notebook(x + w * 0.38, y + h * 0.56, 1.3), k_clock(x + w * 0.76, y + h * 0.5, 22)]
    if it.get("mark"):
        out.append(k_label(x + w * 0.5, y + h * 0.17, it["mark"], WARM_DEEP, KCREAM))
    return "".join(out)


KOMA_ART = {"gap": kp_gap, "measure": kp_measure, "match": kp_match, "go": kp_go, "log": kp_log}


def k_rows(items):
    """並べ方：wide のコマは1段を占める。ほかは2つずつ（余りは1つで1段）"""
    rows, cur = [], []
    for i, it in enumerate(items):
        if it.get("wide"):
            if cur:
                rows.append(cur); cur = []
            rows.append([i])
        else:
            cur.append(i)
            if len(cur) == 2:
                rows.append(cur); cur = []
    if cur:
        rows.append(cur)
    return rows


def art_koma(spec):
    """コマ割り：場面の絵をコマに入れて並べる（標準の図解）。
    items: [{title, text, role, art|scene|icons, mark, key, wide}]、rows（任意。[[0,1],[2],[3,4]] のように番号は0から）、
    loop（任意。最後のコマに出す「次の回は①から」など）、legend（既定は出す）。"""
    items = spec["items"]
    top, y = head(spec)
    out = [top]
    roles = []
    for it in items:
        r = it.get("role", "satellite")
        if r not in roles:
            roles.append(r)
    names = {"human": "人・現地", "satellite": "衛星・解析", "none": "そのほか", "gold": "お金", "green": "自然"}
    if spec.get("legend", True) and len(roles) > 1:
        lx = 24
        for r in roles:
            c = role(r)[0]
            lab = (spec.get("legend_names") or {}).get(r, names.get(r, r))
            out.append(f'<circle cx="{lx+8}" cy="{y+4}" r="8" fill="{c}"/>' + text(lx + 22, y + 10, lab, 16, INK, 700))
            lx += 22 + units(lab) * 16 + 26
        y += 30
    rows = spec.get("rows") or k_rows(items)
    G, X0, X1 = 12, 20, W - 20
    PH = spec.get("art_height", 150)
    for row in rows:
        n = len(row)
        pw = (X1 - X0 - G * (n - 1)) / n
        caps = []
        for i in row:
            it = items[i]
            tl = wrap(it.get("title", ""), (pw - 60) / 20)
            xl = wrap(it.get("text", ""), (pw - 60) / 17) if it.get("text") else []
            caps.append((tl, xl))
        ch = max(18 + len(tl) * 25 + len(xl) * 22 + 6 for tl, xl in caps)
        ch = max(ch, 64)
        for k, i in enumerate(row):
            it = items[i]
            x = X0 + k * (pw + G)
            c, pl, d = role(it.get("role"))
            pid = f'k-{spec.get("id", "x")}-{i}'
            out.append(f'<clipPath id="{pid}"><rect x="{x:.1f}" y="{y:.1f}" width="{pw:.1f}" height="{PH}"/></clipPath><g clip-path="url(#{pid})">')
            if it.get("art"):
                out.append(KOMA_ART[it["art"]](x, y, pw, PH, it, pid))
            elif it.get("scene"):
                out.append(scene(x, y, pw, PH, it["scene"], pid + "s"))
            else:   # 絵の名前だけ：薄い地に大きく並べる
                out.append(scene(x, y, pw, PH, {"sky": "plain", "ground": "none", "icons": it.get("icons", [])}, pid + "s"))
            if spec.get("loop") and i == len(items) - 1:
                out.append(k_label(x + pw - 12, y + 26, spec["loop"], WARM_DEEP, "#ffffff", "end", 15))
            out.append("</g>")
            tl, xl = caps[k]
            cy = y + PH
            out.append(f'<rect x="{x:.1f}" y="{cy:.1f}" width="{pw:.1f}" height="{ch}" fill="#ffffff"/><line x1="{x:.1f}" y1="{cy:.1f}" x2="{x+pw:.1f}" y2="{cy:.1f}" stroke="{DEEP}" stroke-width="2"/>')
            out.append(f'<circle cx="{x+26:.1f}" cy="{cy+ch/2:.1f}" r="15" fill="{c}"/>' + text(x + 26, cy + ch / 2 + 6, str(i + 1), 17, "#ffffff", 800, "middle"))
            ty = cy + (ch - (len(tl) * 25 + len(xl) * 22)) / 2 + 18
            out.append(text(x + 52, ty, tl, 20, DEEP, 800, lh=1.25))
            if xl:
                out.append(text(x + 52, ty + len(tl) * 25 - 2, xl, 17, INK, 400, lh=1.29))
            out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{pw:.1f}" height="{PH + ch}" fill="none" stroke="{DEEP}" stroke-width="3"/>')
        y += PH + ch + G
    f, y = foot(spec, y + 2)
    return svg(y + 14, spec.get("alt", ""), "".join(out) + f)


TYPES = {"art-bar": art_bar, "art-range": art_range, "art-scale": art_scale, "art-icons": art_icons, "art-road": art_road, "art-timeline": art_timeline, "art-cycle": art_cycle,
         "art-bignum": art_bignum, "art-layers": art_layers, "art-vs": art_vs, "art-koma": art_koma}
