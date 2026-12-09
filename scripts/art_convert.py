#!/usr/bin/env python3
"""型に流し込んだ図（cards / flow / split / 項目の少ない bar）を、絵の図の型（scripts/artkit.py）に書き換える下ごしらえ。
絵（アイコン）は言葉から選ぶので、書き換えたあとは必ず目で見て、合わないものを直す。
使い方: python scripts/art_convert.py <旧サイトのクローン> <決まりのファイル>...   （ファイルを書き換える）
"""
import re
import sys
from pathlib import Path

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
import figs  # noqa: E402

KEYS = [
    (r"打ち上げ|ロケット|H3|H-II|射場", "rocket"), (r"地上局|アンテナ|受信|中継", "antenna"),
    (r"デブリ|ごみ|破片", "debris"), (r"測位|GPS|みちびき|GNSS", "pin"),
    (r"条約|法律|(?<!方)法(?!人)|許可|規則|ルール|ガイドライン|協定|規制|認定|ライセンス|許諾|罰", "law"),
    (r"船|港|漁|AIS|海運", "ship"), (r"津波|高潮", "wave"), (r"洪水|浸水|川|水位|海(?!外)|水|雨|氷|雪", "water"),
    (r"雲|天気|気象", "cloud"), (r"夜|暗", "moon"), (r"森|林|木", "tree"), (r"農|田|畑|作物|稲|生育|植生|NDVI", "field"),
    (r"山|地すべり|斜面|標高|地形|DEM|地盤|地震", "mountain"), (r"火|燃|熱", "fire"),
    (r"建物|都市|街|インフラ|道路|橋|ビル", "buildings"), (r"家|住宅", "house"), (r"車|自動車", "car"),
    (r"飛行機|航空", "plane"), (r"ドローン", "drone"),
    (r"工場|製造|メーカー|量産", "factory"),
    (r"円|費用|値段|料金|予算|コスト|お金|売上|価格|投資|基金|補助|資金|収入", "yen"),
    (r"契約|資料|書類|計画|報告|申請|届出|仕様|記録|帳簿|カタログ|見積", "document"),
    (r"地図|範囲|地域|位置|場所|領域|AOI|面積", "map"),
    (r"時間|時刻|納期|頻度|周期|毎日|毎月|\d+日|\d+分|\d+秒|日ごと|日おき", "clock"),
    (r"解析|AI|処理|計算|クラウド|ソフト|API|プラットフォーム|検知|自動", "computer"),
    (r"連携|共創|パートナー|協力|組む|仲介", "handshake"), (r"国際|世界|地球|全球|海外|各国|国連", "globe"),
    (r"数|割合|%|市場|規模|統計|推移|伸び", "chart"), (r"確か|確認|チェック|検証|調べ|見分け|比べ", "magnifier"),
    (r"暗号|守る|安全|セキュリティ|漏", "lock"), (r"部品|技術|開発|試験|設計|仕組み|システム|装置|機器|電源", "gear"),
    (r"レーダー|SAR|電波|マイクロ波", "radar"), (r"光|太陽|昼|可視", "sun"),
    (r"学|教材|人材|育成|検定|知識", "books"),
    (r"人(?!工)|お客|自治体|企業|会社|担当|職員|利用者|研究者|社会|国民|住民|現地", "people"),
    (r"衛星|撮|ランドサット|Landsat|ひまわり|だいち|Sentinel|センチネル|号機|\d号", "satellite"), (r"スマホ|携帯|通信", "phone"), (r"危|注意|リスク|誤", "warning"),
]
SKYK = [(r"衛星|撮|観測|宇宙|軌道", "satellite"), (r"雲|天気|雨", "cloud"), (r"夜", "moon"), (r"昼|太陽|光学|可視", "sun"),
        (r"ドローン", "drone"), (r"飛行機|航空", "plane"), (r"ロケット|打ち上げ", "rocket")]
GNDK = [(r"農|田|畑|作物|植生", "field"), (r"森|林|木", "tree"), (r"建物|都市|街|ビル|インフラ", "buildings"),
        (r"家|住宅", "house"), (r"船|港|漁", "ship"), (r"工場|製造", "factory"), (r"車|自動車", "car"),
        (r"山|斜面|地すべり|標高", "mountain"), (r"人(?!工)|お客|自治体|企業|現地|利用者", "people"), (r"地上局|アンテナ|受信", "antenna")]


def cands(s):
    return [ic for pat, ic in KEYS if re.search(pat, s or "")]


def pick(texts):
    """項目ごとに絵を選ぶ。同じ図の中で同じ絵が重ならないようにする"""
    used, out = set(), []
    for t in texts:
        c = cands(t)
        ic = next((x for x in c if x not in used), c[0] if c else None)
        if ic:
            used.add(ic)
        out.append(ic)
    return out


def scene_for(title, items):
    s = " ".join([title or ""] + list(items or []))
    sky = [ic for pat, ic in SKYK if re.search(pat, s)][:2]
    gnd = [ic for pat, ic in GNDK if re.search(pat, s)][:3]
    sc = {"sky": "night" if "夜" in s else "day"}
    if gnd:
        sc["ground"] = "water" if re.search(r"海|船", s) else ("city" if re.search(r"建物|都市|街", s) else "grass")
        sc["icons"] = sky + gnd
        return sc
    # 地面の物がない話は、絵を1つ大きく（空と地面は描かない）
    c = cands(s)
    return {"sky": "plain", "ground": "none", "icons": sky[:1] + [x for x in c if x not in sky][:2] or ["question"]}


YEAR = re.compile(r"^\s*(\d{4}年|\d{4}|第\d+次|\d{4}年度|\d{4}〜)")


def convert(f):
    t = f.get("type")
    if t == "cards":
        its = f["items"]
        icons = pick([i.get("title", "") + " " + i.get("text", "") for i in its])
        new = {k: v for k, v in f.items() if k not in ("type", "items", "columns")}
        new["type"] = "art-icons"
        new["items"] = [dict({k: v for k, v in i.items()}, **({"icon": ic} if ic else {})) for i, ic in zip(its, icons)]
        return new
    if t == "flow":
        st = f["steps"]
        timeline = sum(1 for s in st if YEAR.match(s.get("title", ""))) >= max(2, len(st) // 2)
        icons = pick([s.get("title", "") + " " + s.get("text", "") for s in st])
        steps = []
        for s, ic in zip(st, icons):
            d = {"title": s.get("title", "")}
            if s.get("text"):
                d["text"] = s["text"]
            if s.get("who") == "human":
                d["role"] = "human"
            if ic:
                d["icon"] = ic
            steps.append(d)
        new = {k: v for k, v in f.items() if k not in ("type", "steps", "legend")}
        new["type"] = "art-timeline" if timeline else "art-road"
        new["steps"] = steps
        return new
    if t == "split":
        panels = []
        for side, default in (("left", "satellite"), ("right", "human")):
            p = f[side]
            panels.append({"title": p.get("title", ""), "role": p.get("role", default), "items": p.get("items", []),
                           "scene": scene_for(p.get("title"), p.get("items"))})
        new = {k: v for k, v in f.items() if k not in ("type", "left", "right", "link", "note")}
        new["type"] = "art-vs"
        new["link"] = f.get("link", "vs")
        if f.get("note"):
            new["note"] = f["note"]
        new["panels"] = panels
        return new
    if t == "bar" and len(f.get("items", [])) <= 3:
        new = {k: v for k, v in f.items() if k not in ("type", "items", "unit")}
        new["type"] = "art-bignum"
        new["items"] = [dict({"value": i["value"], "unit": f.get("unit", ""), "label": i["label"]},
                             **({"role": "none"} if i.get("muted") else {})) for i in f["items"]]
        return new
    if t == "bar":
        new = dict(f); new["type"] = "art-bar"; return new
    if t == "range":
        new = dict(f); new["type"] = "art-range"; return new
    if t == "scale":
        new = dict(f); new["type"] = "art-scale"; return new
    return f


def main():
    kouza, files = sys.argv[1], sys.argv[2:]
    for fn in files:
        doc = yaml.safe_load(Path(fn).read_text(encoding="utf-8"))
        n = 0
        out = []
        for raw in doc["figures"]:
            f = figs.resolve(raw, kouza)
            f.pop("from", None)
            c = convert(f)
            n += c is not f
            out.append(c)
        doc["figures"] = out
        head = "".join(l + "\n" for l in Path(fn).read_text(encoding="utf-8").splitlines() if l.startswith("#"))
        Path(fn).write_text(head + yaml.safe_dump(doc, allow_unicode=True, sort_keys=False, width=1000), encoding="utf-8")
        print(fn, f"{n}/{len(out)} 枚を書き換え")


if __name__ == "__main__":
    main()
