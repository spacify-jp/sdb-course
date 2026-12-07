"""週1回の数字の報告を作り、運営のアドレスへメールで送る。

公開リポジトリの Actions のログは誰でも見られるので、数字はログに出さず、メールだけに書く。
鍵は環境変数から読む（GitHub の Secrets）。無い鍵の項目は「未設定」と書いて飛ばす。

  STRIPE_READ_KEY            Stripe の読み取り専用の鍵
  RESEND_API_KEY             メールの送信
  LINE_CHANNEL_ACCESS_TOKEN  LINE の友だち数と送信数
  CF_API_TOKEN               Cloudflare の解析（任意。Account Analytics:Read）
  GITHUB_TOKEN               自動実行の動いた／動かなかった

  REPORT_TO                  送り先（既定 customer.hub@satellite-to-decision.com）
  DRY_RUN=1                  送らずに report.html に書き出す（手元で確かめるとき）
"""
import datetime as dt
import html
import json
import os
import sys
import urllib.parse
import urllib.request

JST = dt.timezone(dt.timedelta(hours=9))
NOW = dt.datetime.now(JST)
WEEK_AGO = NOW - dt.timedelta(days=7)
TWO_WEEKS_AGO = NOW - dt.timedelta(days=14)
FROM = "Satellite to Decision <customer.hub@satellite-to-decision.com>"
TO = os.environ.get("REPORT_TO", "customer.hub@satellite-to-decision.com")
CF_ACCOUNT = "58532d80f8b14acef185f1e74f7f0f95"
CF_SITE_TAG = os.environ.get("CF_SITE_TAG", "")
REPOS = ["spacify-jp/sdb-course", "spacify-jp/sdb-course-private", "spacify-jp/eisei-kouza"]
LINE_FREE_LIMIT = 200


def req(url, headers=None, data=None, method=None):
    body = None
    if data is not None:
        body = data if isinstance(data, bytes) else json.dumps(data).encode()
    r = urllib.request.Request(url, data=body, headers=headers or {}, method=method)
    with urllib.request.urlopen(r, timeout=30) as res:
        return json.loads(res.read() or b"{}")


# ---------- Stripe ----------
def stripe_list(path, params):
    key = os.environ["STRIPE_READ_KEY"]
    out, after = [], None
    while True:
        p = dict(params, limit=100)
        if after:
            p["starting_after"] = after
        d = req(f"https://api.stripe.com/v1/{path}?" + urllib.parse.urlencode(p),
                {"Authorization": f"Bearer {key}"})
        out += d["data"]
        if not d.get("has_more") or len(out) > 5000:
            return out
        after = d["data"][-1]["id"]


def stripe_section():
    if not os.environ.get("STRIPE_READ_KEY"):
        return {"error": "未設定"}
    t0, t1 = int(WEEK_AGO.timestamp()), int(TWO_WEEKS_AGO.timestamp())
    subs = stripe_list("subscriptions", {"status": "all"})
    active = [s for s in subs if s["status"] in ("active", "trialing", "past_due")]
    by_plan = {}
    for s in active:
        it = s["items"]["data"][0]["price"]
        name = it.get("lookup_key") or it.get("nickname") or it["id"]
        by_plan[name] = by_plan.get(name, 0) + 1
    mrr = 0
    for s in active:
        p = s["items"]["data"][0]["price"]
        amt = p.get("unit_amount") or 0
        iv = (p.get("recurring") or {}).get("interval")
        mrr += amt / 12 if iv == "year" else amt
    new = [s for s in subs if s["created"] >= t0]
    new_prev = [s for s in subs if t1 <= s["created"] < t0]
    canceled = [s for s in subs if (s.get("canceled_at") or 0) >= t0]
    to_cancel = [s for s in active if s.get("cancel_at_period_end")]
    past_due = [s for s in active if s["status"] == "past_due"]
    charges = stripe_list("charges", {"created[gte]": t0})
    paid = [c for c in charges if c["paid"] and c["status"] == "succeeded"]
    failed = [c for c in charges if c["status"] == "failed"]
    gross = sum(c["amount"] for c in paid)
    refunded = sum(c.get("amount_refunded", 0) for c in charges)
    disputes = stripe_list("disputes", {"created[gte]": t0})
    return {
        "active": len(active), "by_plan": by_plan, "mrr": round(mrr),
        "new": len(new), "new_prev": len(new_prev), "canceled": len(canceled),
        "to_cancel": len(to_cancel), "past_due": len(past_due),
        "gross": gross, "refunded": refunded, "failed": len(failed), "disputes": len(disputes),
    }


# ---------- LINE ----------
def line_section():
    tok = os.environ.get("LINE_CHANNEL_ACCESS_TOKEN")
    if not tok:
        return {"error": "未設定"}
    h = {"Authorization": f"Bearer {tok}"}
    out = {}
    day = (NOW - dt.timedelta(days=2)).strftime("%Y%m%d")  # 集計は2日ほど遅れる
    try:
        f = req(f"https://api.line.me/v2/bot/insight/followers?date={day}", h)
        if f.get("status") == "ready":
            out["followers"] = f.get("followers")
            out["blocks"] = f.get("blocks")
            out["targeted"] = f.get("targetedReaches")
    except Exception as e:  # noqa: BLE001
        out["followers_error"] = type(e).__name__
    try:
        out["sent"] = req("https://api.line.me/v2/bot/message/quota/consumption", h).get("totalUsage")
        q = req("https://api.line.me/v2/bot/message/quota", h)
        out["limit"] = q.get("value") if q.get("type") == "limited" else None
    except Exception as e:  # noqa: BLE001
        out["quota_error"] = type(e).__name__
    return out


# ---------- Resend ----------
def resend_section():
    key = os.environ.get("RESEND_API_KEY")
    if not key:
        return {"error": "未設定"}
    try:
        d = req("https://api.resend.com/emails?limit=100", {"Authorization": f"Bearer {key}"})
    except Exception as e:  # noqa: BLE001
        return {"error": f"読めませんでした（{type(e).__name__}）"}
    sent, bounced = 0, 0
    for m in d.get("data", []):
        t = dt.datetime.fromisoformat(m["created_at"].replace(" ", "T").split(".")[0]).replace(tzinfo=dt.timezone.utc)
        if t >= WEEK_AGO:
            sent += 1
            if m.get("last_event") in ("bounced", "complained"):
                bounced += 1
    return {"sent": sent, "bounced": bounced, "capped": len(d.get("data", [])) >= 100}


# ---------- Cloudflare Web Analytics ----------
def cf_section():
    tok = os.environ.get("CF_API_TOKEN")
    if not tok:
        return {"error": "未設定（Cloudflare の読み取り用の鍵がまだありません）"}
    q = """query($a:String!,$s:Time!,$e:Time!,$f:AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject){
      viewer{accounts(filter:{accountTag:$a}){
        total:rumPageloadEventsAdaptiveGroups(limit:1,filter:$f){count sum{visits}}
        pages:rumPageloadEventsAdaptiveGroups(limit:8,filter:$f,orderBy:[count_DESC]){count dimensions{requestPath}}
        refs:rumPageloadEventsAdaptiveGroups(limit:6,filter:$f,orderBy:[count_DESC]){count dimensions{refererHost}}
      }}}"""

    def run(start, end):
        f = {"datetime_geq": start.astimezone(dt.timezone.utc).isoformat(),
             "datetime_lt": end.astimezone(dt.timezone.utc).isoformat(), "bot": 0}
        if CF_SITE_TAG:
            f["siteTag"] = CF_SITE_TAG
        d = req("https://api.cloudflare.com/client/v4/graphql",
                {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"},
                {"query": q, "variables": {"a": CF_ACCOUNT, "s": f["datetime_geq"], "e": f["datetime_lt"], "f": f}})
        if d.get("errors"):
            raise RuntimeError(d["errors"][0].get("message", "error"))
        return d["data"]["viewer"]["accounts"][0]

    try:
        cur, prev = run(WEEK_AGO, NOW), run(TWO_WEEKS_AGO, WEEK_AGO)
    except Exception as e:  # noqa: BLE001
        return {"error": f"読めませんでした（{type(e).__name__}）"}
    tot = lambda a: (a["total"][0]["count"], a["total"][0]["sum"]["visits"]) if a["total"] else (0, 0)  # noqa: E731
    return {"views": tot(cur)[0], "visits": tot(cur)[1], "views_prev": tot(prev)[0], "visits_prev": tot(prev)[1],
            "pages": [(p["dimensions"]["requestPath"], p["count"]) for p in cur["pages"]],
            "refs": [(r["dimensions"]["refererHost"] or "（直接・不明）", r["count"]) for r in cur["refs"]]}


# ---------- 自動実行の死活 ----------
def runs_section():
    tok = os.environ.get("GH_READ_TOKEN") or os.environ.get("GITHUB_TOKEN")
    rows = []
    for repo in REPOS:
        try:
            d = req(f"https://api.github.com/repos/{repo}/actions/runs?per_page=100&created=>={WEEK_AGO.date()}",
                    {"Authorization": f"Bearer {tok}", "Accept": "application/vnd.github+json"} if tok else {})
        except Exception:  # noqa: BLE001
            rows.append((repo, None, None, None, "読めませんでした"))
            continue
        by = {}
        for r in d.get("workflow_runs", []):
            k = r["name"]
            b = by.setdefault(k, {"ok": 0, "ng": 0, "last": None})
            if r["conclusion"] == "success":
                b["ok"] += 1
            elif r["conclusion"] in ("failure", "timed_out", "startup_failure"):
                b["ng"] += 1
            b["last"] = b["last"] or r["conclusion"] or r["status"]
        for k, b in sorted(by.items()):
            rows.append((repo.split("/")[1], k, b["ok"], b["ng"], b["last"]))
        if not by:
            rows.append((repo.split("/")[1], "（この1週間は動いていません）", 0, 0, "-"))
    return rows


# ---------- 組み立て ----------
def yen(n):
    return f"{int(n):,}円"


def delta(cur, prev):
    if prev in (None, 0):
        return ""
    d = cur - prev
    return f"（前週 {prev:,}、{'+' if d >= 0 else ''}{d:,}）"


def build(st, ln, rs, cf, runs):
    E = html.escape
    alerts = []
    if "error" not in st:
        if st["past_due"]:
            alerts.append(f"支払いが遅れている会員が {st['past_due']} 人います")
        if st["failed"]:
            alerts.append(f"決済の失敗が {st['failed']} 件ありました")
        if st["disputes"]:
            alerts.append(f"チャージバック（異議）が {st['disputes']} 件あります。Stripe の画面で対応が要ります")
    if ln.get("sent") is not None and (ln.get("limit") or LINE_FREE_LIMIT):
        lim = ln.get("limit") or LINE_FREE_LIMIT
        if ln["sent"] >= lim * 0.8:
            alerts.append(f"LINE の今月の送信数が {ln['sent']}／{lim} 通です。上限の8割を超えました")
    if "error" not in rs and rs["bounced"]:
        alerts.append(f"届かなかったメールが {rs['bounced']} 通あります")
    ng = [r for r in runs if r[3]]
    if ng:
        alerts.append("止まった自動実行があります：" + "、".join(f"{r[0]} の {r[1]}（失敗 {r[3]} 回）" for r in ng))

    p = []
    p.append(f"<h1 style='font-size:20px'>週の数字 {WEEK_AGO:%-m月%-d日}〜{NOW:%-m月%-d日}</h1>")
    if alerts:
        p.append("<div style='border-left:4px solid #c0392b;padding:6px 12px;background:#fdf1f0'><b>見てほしいこと</b><ul>"
                 + "".join(f"<li>{E(a)}</li>" for a in alerts) + "</ul></div>")
    else:
        p.append("<p style='color:#1e7d32'><b>止まったもの、対応の要るものはありません。</b></p>")

    p.append("<h2 style='font-size:17px'>売上と会員（Stripe）</h2>")
    if "error" in st:
        p.append(f"<p>{E(st['error'])}</p>")
    else:
        plans = "、".join(f"{E(k)} {v}人" for k, v in st["by_plan"].items()) or "なし"
        p.append("<ul>"
                 f"<li>有効な会員 <b>{st['active']}人</b>（{plans}）</li>"
                 f"<li>月あたりの売上の見込み <b>{yen(st['mrr'])}</b>（年額は12で割って計算）</li>"
                 f"<li>新しい会員 <b>{st['new']}人</b>{delta(st['new'], st['new_prev'])}</li>"
                 f"<li>解約 {st['canceled']}人、次の更新で解約予定 {st['to_cancel']}人</li>"
                 f"<li>入金 {yen(st['gross'])}、返金 {yen(st['refunded'])}</li>"
                 "</ul>")

    p.append("<h2 style='font-size:17px'>サイトへの訪問（Cloudflare）</h2>")
    if "error" in cf:
        p.append(f"<p>{E(cf['error'])}</p>")
    else:
        p.append(f"<ul><li>訪問 <b>{cf['visits']:,}</b>{delta(cf['visits'], cf['visits_prev'])}</li>"
                 f"<li>ページの表示 {cf['views']:,}{delta(cf['views'], cf['views_prev'])}</li></ul>")
        p.append("<p>よく見られたページ：" + "、".join(f"{E(a)}（{b}）" for a, b in cf["pages"]) + "</p>")
        p.append("<p>来た元：" + "、".join(f"{E(a)}（{b}）" for a, b in cf["refs"]) + "</p>")

    p.append("<h2 style='font-size:17px'>LINE とメール</h2><ul>")
    if "error" in ln:
        p.append(f"<li>LINE：{E(ln['error'])}</li>")
    else:
        fl = ln.get("followers")
        p.append(f"<li>LINE の友だち {fl if fl is not None else '（集計待ち）'}人"
                 + (f"、ブロック {ln['blocks']}人" if ln.get("blocks") is not None else "") + "</li>")
        lim = ln.get("limit") or LINE_FREE_LIMIT
        if ln.get("sent") is not None:
            p.append(f"<li>LINE の今月の送信 {ln['sent']}／{lim} 通</li>")
    if "error" in rs:
        p.append(f"<li>メール：{E(rs['error'])}</li>")
    else:
        p.append(f"<li>送ったメール {rs['sent']}{'以上' if rs['capped'] else ''} 通（届かなかったもの {rs['bounced']} 通）</li>")
    p.append("</ul>")

    p.append("<h2 style='font-size:17px'>自動実行（この1週間）</h2><table style='border-collapse:collapse;font-size:13px'>"
             "<tr><th align=left>場所</th><th align=left>仕事</th><th>成功</th><th>失敗</th><th>最後</th></tr>")
    for r in runs:
        mark = "#c0392b" if r[3] else "#333"
        p.append(f"<tr style='color:{mark}'><td>{E(str(r[0]))}</td><td>{E(str(r[1]))}</td>"
                 f"<td align=center>{r[2] if r[2] is not None else '-'}</td><td align=center>{r[3] if r[3] is not None else '-'}</td>"
                 f"<td>{E(str(r[4]))}</td></tr>")
    p.append("</table>")
    p.append(f"<p style='color:#777;font-size:12px'>{NOW:%Y-%m-%d %H:%M} に自動で作りました。この報告は運営のアドレスにだけ送っています。</p>")
    body = "<div style=\"font-family:'Hiragino Sans','Helvetica Neue',Arial,Meiryo,sans-serif;color:#12314f;max-width:640px\">" + "\n".join(p) + "</div>"
    subject = f"【週の数字】{NOW:%-m/%-d} " + ("見てほしいことがあります" if alerts else "異常なし")
    return subject, body


def main():
    sections = {}
    for name, fn in [("st", stripe_section), ("ln", line_section), ("rs", resend_section), ("cf", cf_section)]:
        try:
            sections[name] = fn()
        except Exception as e:  # noqa: BLE001  数字はログに出さない。種類だけ
            sections[name] = {"error": f"読めませんでした（{type(e).__name__}）"}
    runs = runs_section()
    subject, body = build(sections["st"], sections["ln"], sections["rs"], sections["cf"], runs)
    if os.environ.get("DRY_RUN"):
        open("report.html", "w", encoding="utf-8").write(body)
        print("report.html に書き出しました")
        return
    key = os.environ["RESEND_API_KEY"]
    req("https://api.resend.com/emails",
        {"Authorization": f"Bearer {key}", "Content-Type": "application/json", "User-Agent": "sdb-ops"},
        {"from": FROM, "to": [TO], "subject": subject, "html": body}, "POST")
    print("送りました")


if __name__ == "__main__":
    sys.exit(main())
