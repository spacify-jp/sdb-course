"""衛星データの要件の相談（RFI・RFP）。business/rfp/（2026-12-16 佐藤さんの依頼）。

衛星データを使いたい会社・団体から、RFI・RFP の水準の要件を6つのステップで受け取り、当社が整えて解析事業者に取り次ぐ。
- 入れる項目は下の STEPS（佐藤さんの表のとおり。◎＝必須は need=True、○＝任意は need=False）
- 画面は assets/rfp.js・rfp.css。対象の範囲は地図に描くか KML・KMZ・GeoJSON・SHP（ZIP）を取り込み、面積・延長・地点の数を自動で出す。
  地図は Leaflet（assets/vendor/leaflet-1.9.4/、BSD-2）と地理院タイル。タイルは「地図を開く」を押したときだけ読む
- 送り先は Supabase の rfp_requests（supabase/rfp.sql）と、まとめの文を support_tickets（kind=business）。
  受け付けのメールと佐藤さん確認の流れは、お問い合わせと同じ（非公開のリポジトリの ops/support/）
- ステップ1（依頼者の情報）は受注側に見せない
- 入れかけの内容は、このブラウザに残す（S2D.store の s2d-rfp-draft-v1。sdb- で始めないので、ログインしても記録の同期には乗らない）
"""
import html
import json

E = html.escape

# 項目の形：text（1行）・area（複数行）・email・tel・radio（1つ選ぶ）・check（いくつでも）・date（日付か未定）
#   note=True で「補足」の1行を付ける。ex は記入例
STEPS = [
    {"id": "s1", "title": "依頼者の情報", "lead": "このステップの内容は、受注側（解析事業者）には見せません。社名を見せるかどうかは、下の項目で選べます。", "fields": [
        {"id": "company", "label": "会社名・団体名", "need": True, "type": "text", "ex": "○○電力株式会社", "ac": "organization"},
        {"id": "dept", "label": "部署", "need": True, "type": "text", "ex": "送変電保守部"},
        {"id": "person", "label": "ご担当者のお名前", "need": True, "type": "text", "ex": "山田 太郎", "ac": "name"},
        {"id": "email", "label": "メールアドレス（会社・団体のもの）", "need": True, "type": "email", "ex": "name@example.co.jp", "help": "受け付けのメールと、要件の確認はこのアドレスに送ります"},
        {"id": "tel", "label": "電話番号", "need": False, "type": "tel", "ex": "03-0000-0000"},
        {"id": "industry", "label": "業種", "need": True, "type": "select", "ex": "インフラ（電力）",
         "opts": ["インフラ（電力）", "インフラ（ガス・水道）", "インフラ（道路・鉄道・橋）", "建設・測量・不動産", "農業・林業", "水産・海洋",
                  "保険・金融", "物流・海運", "エネルギー・資源", "製造・商社", "自治体・官公庁", "防災・環境の調査", "研究・教育", "その他"]},
        {"id": "disclose", "label": "受注側に社名を見せるか", "need": True, "type": "radio", "ex": "確定時に開示",
         "opts": ["伏せる", "確定時に開示", "開示可"], "keys": ["hide", "on_award", "ok"],
         "help": "伏せるを選ぶと、事業者には業種と要件だけを伝えます"},
    ]},
    {"id": "s2", "title": "目的", "lead": "提案の中心になるところです。衛星やデータの名前ではなく、何を決めたいかを書いてください。", "fields": [
        {"id": "decide", "label": "何を判断・決定したいか", "need": True, "type": "area", "ex": "送電鉄塔の基礎の補修を、どの区間から優先するか決めたい"},
        {"id": "use", "label": "結果を誰がどう使うか", "need": True, "type": "radio", "note": True, "ex": "稟議（来年度の保全計画）",
         "opts": ["社内報告", "稟議", "規制当局への提出", "保険の査定", "顧客への納品"], "notep": "補足（例　来年度の保全計画の稟議）"},
        {"id": "see", "label": "見たいもの", "need": True, "type": "check", "note": True, "ex": "変状・沈下",
         "opts": ["変状・沈下", "変化・進捗", "被害の範囲", "土地利用・植生", "浸水", "船舶", "その他"], "notep": "その他のときは、見たいものを書いてください"},
        {"id": "detail", "label": "何が見分けられればよいか", "need": True, "type": "radio", "ex": "mm単位の変位",
         "opts": ["mm単位の変位", "建物1棟", "車1台", "圃場1枚", "広域の傾向", "分からない"]},
        {"id": "now", "label": "いまのやり方と不満", "need": True, "type": "check", "note": True, "ex": "現地踏査。巡視は年1回で、山間部に行けない区間がある",
         "opts": ["航空測量", "ドローン", "現地踏査", "していない"], "notep": "不満（例　巡視は年1回。山間部に行けない区間がある）", "noteneed": True},
        {"id": "risk", "label": "外れた・見逃したときの影響", "need": True, "type": "radio", "note": True, "ex": "大（鉄塔の傾斜は停電につながる）",
         "opts": ["小", "中", "大"], "notep": "補足（例　鉄塔の傾斜は停電につながる）"},
    ]},
    {"id": "s3", "title": "対象", "lead": "地図に描くか、KML・KMZ・GeoJSON・SHP のファイルを取り込んでください。面積・延長・形は自動で計算します。", "fields": [
        {"id": "aoi", "label": "対象の範囲（AOI）", "need": True, "type": "aoi", "ex": "送電線のルートの KML"},
        {"id": "shape", "label": "対象の形", "need": True, "type": "radio", "ex": "線状、延長320km", "opts": ["面", "線状", "複数地点"],
         "help": "地図やファイルから自動で選びます。違うときは選び直してください"},
        {"id": "access", "label": "現地への立ち入り", "need": True, "type": "radio", "ex": "一部不可（山間部）", "opts": ["可", "不可", "一部不可"],
         "extra": "nofly", "note": True, "notep": "補足（例　山間部の一部は立ち入れない）"},
        {"id": "cond", "label": "現地の条件", "need": False, "type": "check", "ex": "植生が密", "opts": ["雲が多い", "夜間が必要", "植生が密", "海上"]},
    ]},
    {"id": "s4", "title": "時期", "lead": "決まっていないところは「未定」「分からない」を選んでかまいません。", "fields": [
        {"id": "period", "label": "対象の期間", "need": True, "type": "period", "ex": "過去3年分＋今後1年"},
        {"id": "freq", "label": "更新の頻度", "need": True, "type": "radio", "ex": "月次", "opts": ["1回", "月次", "週次", "災害時のみ"]},
        {"id": "first", "label": "1回目の結果が要る日", "need": True, "type": "date", "ex": "2027年3月末"},
        {"id": "tasking", "label": "新規撮影（タスキング）の要否", "need": True, "type": "radio", "ex": "分からない",
         "opts": ["必要", "過去の画像で可", "分からない"], "extra": "taskcost"},
    ]},
    {"id": "s5", "title": "成果物と評価", "lead": "", "fields": [
        {"id": "deliver", "label": "欲しい形", "need": True, "type": "check", "ex": "GISデータ＋報告書", "opts": ["報告書", "地図", "GISデータ", "数値表", "API"]},
        {"id": "system", "label": "取り込み先のシステム・形式", "need": True, "type": "text", "ex": "自社GIS、Excelの鉄塔台帳"},
        {"id": "lang", "label": "言語", "need": True, "type": "radio", "ex": "日本語", "opts": ["日本語", "英語", "その他"]},
        {"id": "budget", "label": "予算感", "need": True, "type": "radio", "ex": "〜1,000万、未確保（来年度予算で取る）",
         "opts": ["〜50万円", "〜200万円", "〜1,000万円", "それ以上", "未定"], "extra": "secured"},
        {"id": "stage", "label": "発注予定の時期と稟議の段階", "need": True, "type": "radio", "note": True, "ex": "予算取り",
         "opts": ["情報収集", "予算取り", "今期発注"], "notep": "発注の予定の時期（例　2027年度の上期）"},
        {"id": "criteria", "label": "提案の評価基準", "need": True, "type": "rank", "ex": "精度＞継続性＞価格", "opts": ["価格", "精度", "納期", "実績", "継続性"]},
        {"id": "truth", "label": "正解データの有無", "need": False, "type": "radio", "note": True, "ex": "あり（一部区間の水準測量）",
         "opts": ["あり", "なし"], "notep": "内容（例　一部区間の水準測量）"},
        {"id": "deadline", "label": "提案の締め切り", "need": True, "type": "date", "ex": "2027年1月末"},
    ]},
    {"id": "s6", "title": "条件", "lead": "", "fields": [
        {"id": "license", "label": "データ・成果物のライセンスの範囲", "need": True, "type": "check", "ex": "社内利用＋規制当局への提出",
         "opts": ["社内利用", "グループ会社", "第三者に提出", "公開・再販"]},
        {"id": "combo", "label": "提案の組み合わせ", "need": True, "type": "radio", "ex": "指定なし", "opts": ["衛星のみ", "衛星＋航空測量", "衛星＋ドローン", "指定なし"]},
        {"id": "bidder", "label": "提案者の条件", "need": False, "type": "check", "note": True, "ex": "日本語対応、NDA締結済みのみ",
         "opts": ["日本語対応", "国内の事業者", "NDA締結済みのみ", "Gold会員のみ"], "notep": "国・地域などの条件があれば"},
        {"id": "sub", "label": "下請けの案件か", "need": False, "type": "radio", "ex": "いいえ", "opts": ["はい", "いいえ"]},
        {"id": "share", "label": "相乗りしてよいか", "need": False, "type": "radio", "ex": "不可", "opts": ["可", "不可"],
         "help": "同じ場所・時期の撮影を、ほかの依頼者と分け合ってよいか（費用が下がることがあります）"},
        {"id": "docs", "label": "提供できる資料", "need": False, "type": "area", "ex": "過去の点検報告書",
         "help": "資料の名前を書いてください。ファイルは、送信のあとに届く受け付けのメールに返信して添付してください"},
    ]},
]


def _req(need):
    return '<span class="req">必須</span>' if need else '<span class="opt">任意</span>'


def _field(f):
    fid, t = f["id"], f["type"]
    ex = f.get("ex", "")
    lab = f'<p class="rf-lab" id="l-{fid}">{E(f["label"])}{_req(f["need"])}</p>'
    exs = f'<p class="rf-ex">記入例　{E(ex)}</p>' if ex else ""
    help_ = f'<p class="help">{E(f["help"])}</p>' if f.get("help") else ""
    if t in ("text", "email", "tel"):
        ac = f' autocomplete="{f["ac"]}"' if f.get("ac") else (' autocomplete="email"' if t == "email" else (' autocomplete="tel"' if t == "tel" else ""))
        ctl = f'<input type="{t}" id="f-{fid}" maxlength="200" aria-labelledby="l-{fid}" placeholder="例　{E(ex)}"{ac}>'
        exs = ""
    elif t == "area":
        ctl = f'<textarea id="f-{fid}" maxlength="1500" aria-labelledby="l-{fid}" placeholder="例　{E(ex)}"></textarea>'
        exs = ""
    elif t == "select":
        ctl = f'<select id="f-{fid}" aria-labelledby="l-{fid}"><option value="">選んでください</option>' + "".join(f"<option>{E(o)}</option>" for o in f["opts"]) + "</select>"
    elif t in ("radio", "check"):
        it = "radio" if t == "radio" else "checkbox"
        keys = f.get("keys") or f["opts"]
        ctl = f'<div class="rf-chips" role="{"radiogroup" if t == "radio" else "group"}" aria-labelledby="l-{fid}">' + "".join(
            f'<label class="rf-chip"><input type="{it}" name="f-{fid}" value="{E(k)}" data-t="{E(o)}"><span>{E(o)}</span></label>' for o, k in zip(f["opts"], keys)) + "</div>"
    elif t == "date":
        ctl = (f'<div class="rf-row"><input type="date" id="f-{fid}" aria-labelledby="l-{fid}">'
               f'<label class="rf-chip"><input type="checkbox" id="f-{fid}-tbd"><span>未定</span></label></div>')
    elif t == "period":
        ctl = ('<div class="rf-period">'
               '<div class="rf-row"><label class="rf-chip"><input type="checkbox" id="f-period-past"><span>過去の分</span></label>'
               '<label class="rf-in">いつから <input type="month" id="f-period-from" aria-label="過去の分はいつから"></label></div>'
               '<div class="rf-row"><label class="rf-chip"><input type="checkbox" id="f-period-next"><span>これからの分</span></label>'
               '<label class="rf-in">いつまで <input type="month" id="f-period-to" aria-label="これからの分はいつまで"></label></div></div>')
    elif t == "rank":
        ctl = (f'<div class="rf-chips rf-rank" role="group" aria-labelledby="l-{fid}">' + "".join(
            f'<button type="button" class="rf-chip" data-v="{E(o)}" aria-pressed="false"><b class="rf-no"></b><span>{E(o)}</span></button>' for o in f["opts"])
            + '</div><p class="help">大事な順に押してください。押した順に1位から順位が付きます（もう一度押すと外れます）。全部に付けなくてもかまいません。</p>')
    elif t == "aoi":
        ctl = """<div class="rf-aoi">
  <div class="rf-row rf-aoi-btns">
    <button type="button" class="btn line sm" id="aoi-open">地図を開いて描く</button>
    <label class="btn line sm rf-file">ファイルを取り込む<input type="file" id="aoi-file" accept=".kml,.kmz,.geojson,.json,.zip,.shp" hidden></label>
    <button type="button" class="btn line sm" id="aoi-clear" hidden>範囲を消す</button>
  </div>
  <p class="help">ファイルは KML・KMZ・GeoJSON と、SHP（.shp・.dbf・.prj などをまとめた ZIP。緯度経度のもの）を読めます。ファイルの中身は、送信するまでこのブラウザの外に出ません。</p>
  <div class="rf-map-wrap" id="aoi-wrap" hidden>
    <div class="rf-tools" role="toolbar" aria-label="描き方">
      <button type="button" class="rf-chip" data-draw="poly">面を描く</button><button type="button" class="rf-chip" data-draw="line">線を描く</button><button type="button" class="rf-chip" data-draw="pt">地点を置く</button>
      <button type="button" class="rf-chip rf-done" id="aoi-finish" hidden>描き終える</button>
    </div>
    <p class="help" id="aoi-tip">描き方を選んで、地図を押していきます。面と線は「描き終える」で閉じます。</p>
    <div id="aoi-map" class="rf-map"></div>
  </div>
  <div class="rf-aoi-sum" id="aoi-sum" hidden></div>
  <p class="err" id="aoi-err" role="alert"></p>
  <label class="rf-in rf-aoi-text">地図やファイルが無いときは、地名や範囲を文字で <input type="text" id="f-aoi-text" maxlength="300" placeholder="例　○○線の△△変電所から□□開閉所まで"></label>
</div>"""
    else:
        raise ValueError(t)
    extra = ""
    if f.get("extra") == "nofly":
        extra = '<label class="rf-chip rf-sub"><input type="checkbox" id="f-nofly"><span>飛行禁止の空域を含む</span></label>'
    elif f.get("extra") == "secured":
        extra = ('<div class="rf-chips rf-sub" role="radiogroup" aria-label="予算は確保済みか"><label class="rf-chip"><input type="radio" name="f-secured" value="確保済み" data-t="確保済み"><span>予算は確保済み</span></label>'
                 '<label class="rf-chip"><input type="radio" name="f-secured" value="未確保" data-t="未確保"><span>まだ確保していない</span></label></div>')
    elif f.get("extra") == "taskcost":
        extra = '<div class="rf-cost" id="task-cost" hidden></div>'
    note = ""
    if f.get("note"):
        note = f'<input type="text" class="rf-note" id="f-{fid}-note" maxlength="500" aria-label="{E(f["label"])}の補足" placeholder="{E(f.get("notep", "補足"))}">'
    need = ' data-need="1"' if f["need"] else ""
    nn = ' data-noteneed="1"' if f.get("noteneed") else ""
    return (f'<div class="rf-f" data-id="{fid}" data-type="{t}" data-label="{E(f["label"])}"{need}{nn}>{lab}{ctl}{extra}{note}{help_}{exs}'
            f'<p class="err">{"入れてください" if t in ("text", "email", "tel", "area", "select") else "選んでください"}。</p></div>')


def form_html(r):
    nav = "".join(f'<li data-s="{i}"><b>{i + 1}</b><span>{E(s["title"])}</span></li>' for i, s in enumerate(STEPS)) + f'<li data-s="{len(STEPS)}"><b>{len(STEPS) + 1}</b><span>確認</span></li>'
    steps = "".join(
        f'<section class="rf-step" data-s="{i}" hidden><h2>ステップ{i + 1}　{E(s["title"])}</h2>' + (f'<p class="rf-lead">{E(s["lead"])}</p>' if s["lead"] else "")
        + "".join(_field(f) for f in s["fields"]) + "</section>"
        for i, s in enumerate(STEPS))
    return f"""<ol class="rf-nav" id="rf-nav" aria-label="入力のステップ">{nav}</ol>
<form class="form rf-form" id="rf" novalidate>
{steps}
<section class="rf-step" data-s="{len(STEPS)}" hidden><h2>ステップ{len(STEPS) + 1}　確認</h2>
  <p class="rf-lead">内容を確かめて送ってください。直すときは、見出しの「直す」から戻れます。</p>
  <div id="rf-sum"></div>
  <div class="hp" aria-hidden="true"><label for="rf-web">この欄は空のままにしてください</label><input type="text" id="rf-web" tabindex="-1" autocomplete="off"></div>
  <div class="f agree" data-need="agree"><input type="checkbox" id="rf-agree"><label for="rf-agree"><a href="{r}privacy/" target="_blank">プライバシーポリシー</a>に同意して送信します<span class="req">必須</span></label><p class="err" style="flex-basis:100%">同意のチェックを入れてください。</p></div>
</section>
<div class="rf-bar">
  <button type="button" class="btn line" id="rf-back">戻る</button>
  <span class="rf-saved" id="rf-saved" aria-live="polite"></span>
  <button type="button" class="btn" id="rf-next">次へ</button>
  <button type="submit" class="btn gold" id="rf-send" hidden>この内容で送る</button>
</div>
<p class="err" id="rf-fail" role="alert" style="margin-top:10px">送信できませんでした。通信の状態を確かめて、もう一度お試しください。入れた内容はこのブラウザに残っています。</p>
</form>
<div class="done-box" id="rf-done" role="status" tabindex="-1"><h2 style="margin-top:0;font-size:19px">要件を受け付けました</h2>
<p>ご入力のメールアドレスに、受け付けのメールをお送りしました。担当者が要件を読み、足りない点があればメールでおうかがいします。提供できる資料は、受け付けのメールに返信して添付してください。</p>
<p style="margin-bottom:0"><a href="{r}business/">法人の方へ に戻る</a></p></div>
<noscript><p>この入力の画面は JavaScript を使います。使えない場合は<a href="{r}contact/?kind=business">お問い合わせ</a>から、目的・対象・時期・成果物・条件をお書きください。</p></noscript>"""


FLOW = [
    ("要件を入れる", "このページの6つのステップに入れて送ります。決まっていない項目は「分からない」「未定」を選べます"),
    ("当社が要件を整える", "担当者が読み、足りない点や、衛星では難しい点があればメールでおうかがいします"),
    ("事業者に取り次ぐ", "要件に合いそうな解析事業者に、ステップ2〜6の内容を渡します。社名はステップ1で選んだとおりに扱います"),
    ("提案と見積もりを比べる", "届いた提案を、ステップ5で付けた評価の順位で比べます。決めるのは貴社です"),
]


def flow_html():
    return '<ol class="rf-flow">' + "".join(f'<li><b>{i + 1}</b><div><h3>{E(h)}</h3><p>{E(d)}</p></div></li>' for i, (h, d) in enumerate(FLOW)) + "</ol>"


def business_section(r):
    """法人の方へ（business/）に置く説明とボタン"""
    steps = "・".join(s["title"] for s in STEPS)
    return f"""<h2 id="rfp">衛星データの要件の相談（RFI・RFP）</h2>
<p>「衛星データで確かめたいことはあるが、どの事業者に、何をどう頼めばよいか分からない」ときに。要件を6つのステップ（{E(steps)}）で入れていただくと、当社が要件を整え、合いそうな解析事業者に取り次ぎます。解析そのものは事業者が行います。</p>
<p>情報を集めている段階（RFI）でも、提案を募る段階（RFP）でも使えます。会社名・部署・ご担当者などの依頼者の情報は、受注側には見せません。</p>
{flow_html()}
<p class="rf-cta"><a class="btn gold" href="{r}business/rfp/">要件を入れて相談する（RFI・RFP）</a></p>"""


def build(b):
    path = "business/rfp/index.html"
    r = b.rel(path)
    lead = "衛星データで判断したいこと、対象の場所と時期、欲しい成果物と条件を、6つのステップで入れてください。当社が要件を整えて、合いそうな解析事業者に取り次ぎます。"
    body = b.pagehead("衛星データの要件の相談（RFI・RFP）", lead, ((r, "トップ"), (r + "business/", "法人の方へ"), ("", "要件の相談")), "RFI / RFP") + f"""
<div class="narrow" style="padding-top:26px;padding-bottom:60px">
<details class="rf-about"><summary>送ったあとの流れ</summary>{flow_html()}</details>
{form_html(r)}
</div>"""
    extra = (f'<link rel="stylesheet" href="{r}assets/vendor/leaflet-1.9.4/leaflet.css">\n'
             f'<link rel="stylesheet" href="{r}assets/rfp.css">\n')
    spec = {"steps": [{"id": s["id"], "title": s["title"], "fields": [{"id": f["id"], "label": f["label"], "type": f["type"], "need": f["need"]} for f in s["fields"]]} for s in STEPS]}
    body += f'<script>window.RFP = {json.dumps(spec, ensure_ascii=False)};</script>'
    b.pub_page(path, "衛星データの要件の相談（RFI・RFP）　解析事業者への取り次ぎ",
               "衛星データで判断したいこと、対象の範囲（地図・KML）、時期、成果物、予算、評価基準を入れると、要件を整えて解析事業者に取り次ぎます。RFI・RFP の段階のどちらでも。依頼者の情報は受注側に見せません。",
               body, "business/", extra_head=extra, scripts=("assets/vendor/leaflet-1.9.4/leaflet.js", "assets/rfp.js"))
