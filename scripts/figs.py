#!/usr/bin/env python3
"""講座の図を、図の決まり（YAML）から SVG にする。

図の描き方は旧サイト（spacify-jp/eisei-kouza）の scripts/figures.py をそのまま使う（型・色・書体をそろえる）。
型の一覧と書き方は、旧サイトの patterns/figures.md。新しく図を書く前に、旧サイトの図の在庫
（data/figure_library.json、`python scripts/figure_library.py <言葉>` で探せる）から使えるものを探す。

使い方：
  python scripts/figs.py <旧サイトのクローン> course/figspec/ch01.yaml …
      → course/figdata.js（window.FIGDATA）の assets/fig/<章>/<図>.svg を作り直す（無料の章）
  python scripts/figs.py <旧サイトのクローン> <決まりのファイル> --out <フォルダ>
      → <フォルダ>/<章>/<図>.svg に書き出す（会員の章。非公開のリポジトリで使う）

決まりのファイル（course/figspec/chNN.yaml）：
  chapter: ch01
  figures:
    - id: iss                       # 図の名前（章の figures に "iss": "assets/fig/ch01/iss.svg" と登録する）
      from: exam-ch01-s3/iss        # 在庫の図をそのまま使う（旧サイトの figures/<名前>.yaml の図）
      alt: …                        # 書けば在庫の図の項目を上書きする（type 以外は何でも）
    - id: agencies                  # 新しく書く図は、旧サイトと同じ書き方で
      type: cards
      alt: …
      items: […]

絵の図（2026-12-09）：場面・道のり・年表・まわる図・大きな数字・層・絵つきカードは scripts/artkit.py の型
（type: art-vs / art-road / art-timeline / art-cycle / art-bignum / art-layers / art-icons）。
手順・流れの図の標準は art-koma（コマ割り。決まりは docs/figure-standard.md）。
地球と軌道、断面など1枚ごとに描く絵は scripts/figart.py に関数を書き、type: custom, fn: <章>/<名前> で使う。

本文には、図を置きたい段落のあいだに <!--fig:<図の名前>|<図の説明>--> と書く（learn/engine.js の inlineFigs）。
"""
import argparse
import json
import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import artkit as AK  # noqa: E402  絵の図の型（art-…）
import figart as FA  # noqa: E402  手で描いた絵の図（type: custom, fn: 章/名前）


def load_lib(kouza):
    sys.path.insert(0, str(Path(kouza) / "scripts"))
    import figures as F  # noqa: E402  旧サイトの図の描き方
    return F


def resolve(spec, kouza):
    """from: があれば、在庫の図の決まりを読み、ここで書いた項目で上書きする。"""
    if "from" not in spec:
        return spec
    name, fid = spec["from"].split("/", 1)
    doc = yaml.safe_load((Path(kouza) / "figures" / f"{name}.yaml").read_text(encoding="utf-8")) or {}
    base = next((f for f in doc.get("figures", []) if f["id"] == fid), None)
    if base is None:
        raise SystemExit(f"在庫に図がありません: {spec['from']}")
    out = dict(base)
    out.update({k: v for k, v in spec.items() if k != "from"})
    return out


def render_all(spec_file, kouza, F):
    doc = yaml.safe_load(Path(spec_file).read_text(encoding="utf-8"))
    chap = doc["chapter"]
    out = {}
    figs = dict(FA.FIGS)
    AK.KOMA_ART.update(getattr(FA, "KOMA", {}))   # コマ割りの絵（art: 名前）を足す
    local = Path(spec_file).resolve().parent / "figart_local.py"   # 会員の章の絵は非公開のリポジトリに置く
    if local.exists():
        import importlib.util
        m = importlib.util.spec_from_file_location("figart_local", local)
        mod = importlib.util.module_from_spec(m); m.loader.exec_module(mod)
        figs.update(mod.FIGS)
        AK.KOMA_ART.update(getattr(mod, "KOMA", {}))
    for raw in doc.get("figures", []):
        fig = resolve(raw, kouza)
        if fig["type"] == "custom":   # 手で描いた絵の図（scripts/figart.py の FIGS）
            out[f"{chap}/{raw['id']}.svg"] = figs[fig["fn"]]()
            continue
        if fig["type"].startswith("art-"):   # 絵の図の型（scripts/artkit.py）
            out[f"{chap}/{raw['id']}.svg"] = AK.TYPES[fig["type"]](fig)
            continue
        if fig["type"] not in F.TYPES:
            raise SystemExit(f"{spec_file}: 図の型 '{fig['type']}' は旧サイトの patterns/figures.md にありません")
        h, body = F.TYPES[fig["type"]](fig)
        out[f"{chap}/{raw['id']}.svg"] = F.svg(h, body, fig.get("alt", raw["id"]))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("kouza", help="旧サイト（eisei-kouza）のクローン")
    ap.add_argument("specs", nargs="+")
    ap.add_argument("--out", help="SVG を書き出すフォルダ（省略すると course/figdata.js を直す）")
    a = ap.parse_args()
    F = load_lib(a.kouza)
    made = {}
    for s in a.specs:
        made.update(render_all(s, a.kouza, F))
    if a.out:
        for rel, svg in made.items():
            p = Path(a.out) / rel
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(svg, encoding="utf-8")
    else:
        import base64
        fd = ROOT / "course" / "figdata.js"
        txt = fd.read_text(encoding="utf-8")
        m = re.match(r"\s*window\.FIGDATA\s*=\s*(\{.*\})\s*;?\s*$", txt, re.S)
        data = json.loads(m.group(1))
        for rel, svg in made.items():
            data["assets/fig/" + rel] = "data:image/svg+xml;base64," + base64.b64encode(svg.encode()).decode()
        fd.write_text("window.FIGDATA = " + json.dumps(data, ensure_ascii=False) + ";\n", encoding="utf-8")
    print(f"図を {len(made)} 枚作りました")


if __name__ == "__main__":
    main()
