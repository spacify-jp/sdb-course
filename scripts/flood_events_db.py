"""浸水域を調べる（lab/flood/）の災害の一覧を、データベースから足す（2026-12-18 佐藤さん「データベースに繋げて、
その日付の情報と、Sentinelの解析が可能なものだけをラベルで見てわかるようにできる？」）。

- 海外は Copernicus Emergency Management Service（EMS）の Rapid Mapping の公開の一覧から、水害（Flood）の
  発生の日時と、地図を作った範囲（AOI）を取る（2023年から。名前・国・AOI の名前は英語のまま）
- 日本は EMS・GDACS にほとんど載らないので、国土地理院が浸水推定図を出した水害を JAPAN に手で足す
  （範囲は町のあたりの四角。結果は確かめていないので「未確認」の札）
- どれも Planetary Computer の sentinel-1-rtc を STAC で探し、lab/flood/ と同じ決まり
  （災害の日の0時〔日本時間〕から12日のうち＝後、その前48日＝前、同じ軌道）で前後の組があるかを調べる。
  組があれば pair（軌道・前と後の撮影の日時）を入れ、画面に「解析できる」の札を出す
- 結果は data/flood-events-db.json。調べ済みの災害（id が同じもの）は調べ直さないので、
  publish.yml でサイトを作るたびに動かしても、新しい災害の分だけ問い合わせる。失敗したら前のファイルのまま
- 手で結果を確かめたもの（data/flood-events.json）はこのファイルに入れない（画面で先に出す）

使い方  python scripts/flood_events_db.py [--refresh]   （--refresh は全部を調べ直す）
"""

import json
import math
import re
import sys
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "flood-events-db.json"
EMS_LIST = "https://rapidmapping.emergency.copernicus.eu/backend/dashboard-api/public-activations-info/?limit=100"
EMS_ONE = "https://rapidmapping.emergency.copernicus.eu/backend/dashboard-api/public-activations/?code="
STAC = "https://planetarycomputer.microsoft.com/api/stac/v1/search"
POST_DAYS, PRE_DAYS, MAX_KM2, BOX_KM = 12, 48, 200, 12   # assets/flood.js とそろえる。広すぎる AOI は中心の 12km 四方
MAX_AOIS = 3     # 1つの災害から載せる範囲の数

COUNTRY = {"Albania": "アルバニア", "Austria": "オーストリア", "Belgium": "ベルギー", "Bolivia": "ボリビア", "Bosnia and Herzegovina": "ボスニア・ヘルツェゴビナ",
           "Brazil": "ブラジル", "Bulgaria": "ブルガリア", "Cameroon": "カメルーン", "Colombia": "コロンビア", "Croatia": "クロアチア", "Czechia": "チェコ",
           "Ecuador": "エクアドル", "France": "フランス", "Germany": "ドイツ", "Greece": "ギリシャ", "Hungary": "ハンガリー", "Ireland": "アイルランド",
           "Italy": "イタリア", "Latvia": "ラトビア", "Libya": "リビア", "Lithuania": "リトアニア", "Maldives": "モルディブ", "Mexico": "メキシコ",
           "Montenegro": "モンテネグロ", "Mozambique": "モザンビーク", "Nepal": "ネパール", "Nigeria": "ナイジェリア", "Norway": "ノルウェー",
           "Pakistan": "パキスタン", "Panama": "パナマ", "Poland": "ポーランド", "Portugal": "ポルトガル", "Romania": "ルーマニア", "Slovakia": "スロバキア",
           "Slovenia": "スロベニア", "South Africa": "南アフリカ", "Spain": "スペイン", "Sri Lanka": "スリランカ", "Sudan": "スーダン", "Sweden": "スウェーデン",
           "Uganda": "ウガンダ", "United Kingdom": "イギリス", "Viet Nam": "ベトナム", "Japan": "日本"}

# 日本の水害（国土地理院が浸水推定図を出したもの）。範囲は町のあたり。結果は確かめていない
JAPAN = [
    ("mogami-2024", "令和6年7月25日からの大雨", "最上川（山形県戸沢村・新庄市のあたり）", "2024-07-25", [140.15, 38.70, 140.32, 38.80]),
    ("arase-2024", "令和6年7月25日からの大雨", "荒瀬川（山形県酒田市のあたり）", "2024-07-25", [139.88, 38.90, 140.00, 38.99]),
    ("noto-2024", "令和6年9月 能登半島の大雨", "河原田川・町野川（石川県輪島市のあたり）", "2024-09-21", [136.85, 37.35, 137.05, 37.42]),
    ("akita-2023", "令和5年7月の大雨", "太平川・旧雄物川（秋田県秋田市のあたり）", "2023-07-15", [140.08, 39.66, 140.20, 39.76]),
    ("iwaki-2023", "令和5年台風第13号", "夏井川・新川（福島県いわき市のあたり）", "2023-09-08", [140.82, 36.98, 140.94, 37.08]),
    ("toyokawa-2023", "令和5年台風第2号と梅雨前線の大雨", "豊川（愛知県豊川市・豊橋市のあたり）", "2023-06-02", [137.33, 34.78, 137.45, 34.88]),
    ("sekikawa-2022", "令和4年8月3日からの大雨", "荒川（新潟県村上市・関川村のあたり）", "2022-08-04", [139.45, 38.03, 139.60, 38.12]),
    ("oishida-2020", "令和2年7月豪雨", "最上川（山形県大石田町のあたり）", "2020-07-28", [140.32, 38.55, 140.42, 38.63]),
    ("ozu-2018", "平成30年7月豪雨", "肱川（愛媛県大洲市のあたり）", "2018-07-07", [132.50, 33.48, 132.62, 33.56]),
    ("oppe-2019", "令和元年東日本台風（台風第19号）", "越辺川・都幾川（埼玉県川越市・東松山市のあたり）", "2019-10-12", [139.40, 35.93, 139.52, 36.02]),
]


def get(url, body=None, timeout=60):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body else None,
                                 headers={"Content-Type": "application/json", "User-Agent": "s2d-flood-list"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


def km2(b):
    lat = math.radians((b[1] + b[3]) / 2)
    return (b[2] - b[0]) * 111.32 * math.cos(lat) * (b[3] - b[1]) * 110.57


def fit(b):
    """広すぎる範囲は、中心の BOX_KM 四方にする（lab/flood/ は 200km² まで）"""
    if km2(b) <= MAX_KM2:
        return [round(v, 4) for v in b], False
    cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
    dy = BOX_KM / 2 / 110.57
    dx = BOX_KM / 2 / (111.32 * math.cos(math.radians(cy)))
    return [round(cx - dx, 4), round(cy - dy, 4), round(cx + dx, 4), round(cy + dy, 4)], True


def bounds(wkt):
    nums = [float(v) for v in re.findall(r"-?\d+(?:\.\d+)?", wkt)]
    xs, ys = nums[0::2], nums[1::2]
    return [min(xs), min(ys), max(xs), max(ys)]


def jst_day(t):
    """発生の日時（UTC）から、lab/flood/ に入れる「災害の日」（日本時間の日付）を決める。
    ツールは災害の日の0時（日本時間）から後の画像を探すので、発生より前の画像が「後」に入らないよう、
    0時ちょうどでなければ次の日にする"""
    d = datetime.fromisoformat(t.replace("Z", "")).replace(tzinfo=timezone.utc).astimezone(timezone(timedelta(hours=9)))
    if (d.hour, d.minute, d.second) != (0, 0, 0):
        d += timedelta(days=1)
    return d.strftime("%Y-%m-%d")


def iso(d):
    return d.strftime("%Y-%m-%dT%H:%M:%SZ")


def pair(b, date):
    """lab/flood/ と同じ決まりで、前後の組（同じ軌道）を探す。いちばん早い後の画像の組を返す"""
    ev = datetime.fromisoformat(date + "T00:00:00+09:00").astimezone(timezone.utc)
    def search(a, z):
        j = get(STAC, {"collections": ["sentinel-1-rtc"], "bbox": b, "datetime": iso(a) + "/" + iso(z), "limit": 200})
        g = {}
        for f in j.get("features", []):
            p = f["properties"]
            g.setdefault((p["sat:relative_orbit"], p["sat:orbit_state"]), []).append(p["datetime"])
        return g
    post = search(ev, ev + timedelta(days=POST_DAYS + 1))
    pre = search(ev - timedelta(days=PRE_DAYS), ev)
    best = None
    for k, ds in post.items():
        if k in pre:
            c = {"orbit": k[0], "state": k[1], "post": min(ds), "pre": max(pre[k])}
            if not best or c["post"] < best["post"]:
                best = c
    return best


def ems_events():
    out, url = [], EMS_LIST
    while url:
        j = get(url)
        out += [r for r in j["results"] if r.get("category") == "Flood"]
        url = j.get("next")
    return out


def main():
    refresh = "--refresh" in sys.argv
    old = {}
    if OUT.exists() and not refresh:
        old = {e["id"]: e for e in json.loads(OUT.read_text(encoding="utf-8")).get("events", [])}
    events = []

    def add(e):
        if e["id"] in old and "pair" in old[e["id"]]:
            e["pair"] = old[e["id"]]["pair"]
        else:
            try:
                e["pair"] = pair(e["bbox"], e["date"])
            except Exception as x:   # 調べられなかったものは次の回にもう一度
                print("pair failed", e["id"], x, file=sys.stderr)
                return
        events.append(e)

    for id_, name, place, date, b in JAPAN:
        add({"id": id_, "region": "日本", "name": name, "place": place, "date": date, "bbox": b, "src": "国土地理院の浸水推定図がある水害",
             "see": "データベースから載せた水害で、結果は確かめていません。範囲は町のあたりの四角です。"})

    try:
        acts = ems_events()
    except Exception as x:
        print("EMS list failed", x, file=sys.stderr)
        acts = None
    if acts is None:   # 一覧が取れなければ、前の海外の分をそのまま残す
        events += [e for e in old.values() if e.get("region") == "海外" and e not in events]
    else:
        for a in acts:
            code = a["code"]
            known = [e for e in old.values() if e["id"].startswith(code.lower() + "-")]
            if known and not refresh:
                events += known
                continue
            try:
                d = get(EMS_ONE + code)["results"][0]
            except Exception as x:
                print("EMS one failed", code, x, file=sys.stderr)
                continue
            country = "・".join(COUNTRY.get(c["name"], c["name"]) for c in d.get("countries", []))
            date = jst_day(d.get("eventTime") or a["eventTime"])
            for i, aoi in enumerate((d.get("aois") or [])[:MAX_AOIS]):
                if not aoi.get("extent"):
                    continue
                b, cut = fit(bounds(aoi["extent"]))
                see = "データベースから載せた水害で、結果は確かめていません。"
                if cut:
                    see += "地図を作った範囲が広いので、その真ん中の12km四方を入れています。地図で囲み直して調べられます。"
                add({"id": f"{code.lower()}-{i + 1}", "region": "海外", "name": d.get("name") or a["name"], "place": f"{aoi.get('name', '')}（{country}）",
                     "date": date, "bbox": b, "src": f"Copernicus EMS {code}", "link": f"https://rapidmapping.emergency.copernicus.eu/{code}",
                     "see": see})

    events.sort(key=lambda e: e["date"], reverse=True)
    for e in events:
        if e.get("pair"):
            e["orbit"] = e["pair"]["orbit"]
    OUT.write_text(json.dumps({"note": __doc__.strip().splitlines()[0], "updated": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                               "events": events}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    ok = sum(1 for e in events if e.get("pair"))
    print(f"{len(events)} 件（前後の組あり {ok} 件）")


if __name__ == "__main__":
    main()
