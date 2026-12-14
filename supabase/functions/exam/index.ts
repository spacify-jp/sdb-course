// 独自資格の検定の申し込み（受験料は一回払い）。ログインしている人だけ。
//   { action: "checkout", round, name, name_en, back } → 申し込みの行を作り、Stripe の支払い画面（Checkout）の URL を返す
//   { action: "confirm", entry }                         → Stripe に支払いを確かめ、済んでいれば受験番号を付けて「paid」にする
// 支払いの確定は2通り：stripe-webhook の知らせ（kind=exam。画面を閉じた人もここで確定）と、戻ってきた画面・申し込みの一覧を開いたときの confirm。どちらが先でも同じ番号になる。
// 必要な秘密の値：STRIPE_SECRET_KEY（stripe-checkout と同じもの）。Supabase の URL と鍵は自動で入る。
// 表は supabase/exams.sql。Verify JWT はオンのままでよい（ログインした人だけが呼ぶ）。
const keyOf = (legacy: string, multi: string) => Deno.env.get(legacy) || (() => {
  try { const o = JSON.parse(Deno.env.get(multi) || "{}"); return (o.default || Object.values(o)[0] || "") as string; } catch { return ""; }
})();
// 2026-12-12 に独自ドメインへ移した。前のアドレス（GitHub Pages）は転送されるが、開いたままの画面のために残す
const ALLOWED = ["https://satellite-to-decision.com", "https://www.satellite-to-decision.com", "https://spacify-jp.github.io", "http://localhost:8811"];
const SITE = Deno.env.get("SITE_URL") || "https://satellite-to-decision.com/";

const cors = (origin: string) => ({
  "Access-Control-Allow-Origin": ALLOWED.includes(origin) ? origin : ALLOWED[0],
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: unknown, status: number, origin: string) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });

async function stripe(path: string, params?: URLSearchParams, method = "POST") {
  const key = Deno.env.get("STRIPE_SECRET_KEY");
  if (!key) throw new Error("STRIPE_SECRET_KEY が設定されていません");
  const url = "https://api.stripe.com/v1/" + path + (method === "GET" && params ? "?" + params : "");
  const r = await fetch(url, {
    method,
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded", "Stripe-Version": "2024-06-20" },
    body: method === "GET" ? undefined : params,
  });
  const data = await r.json();
  if (!r.ok) throw new Error("Stripe: " + (data.error?.message || r.status));
  return data;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") || "";
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return json({ error: "method" }, 405, origin);
  try {
    const SB = Deno.env.get("SUPABASE_URL")!, ANON = keyOf("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS"), SR = keyOf("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
    const u = await fetch(SB + "/auth/v1/user", { headers: { Authorization: req.headers.get("Authorization") || "", apikey: ANON } });
    if (!u.ok) return json({ error: "login" }, 401, origin);
    const user = await u.json();
    const rest = (path: string, init: RequestInit = {}) => fetch(SB + "/rest/v1/" + path, {
      ...init, headers: { apikey: SR, Authorization: "Bearer " + SR, "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers || {}) },
    }).then(async (r) => { const d = await r.json().catch(() => null); if (!r.ok) throw new Error("db: " + JSON.stringify(d)); return d; });

    const body = await req.json().catch(() => ({}));

    if (body.action === "checkout") {
      const name = String(body.name || "").trim().slice(0, 40), nameEn = String(body.name_en || "").trim().slice(0, 60);
      if (!name || !/^[A-Za-z][A-Za-z .'-]*$/.test(nameEn)) return json({ error: "name" }, 400, origin);
      const rounds = await rest("exam_rounds?select=*&id=eq." + encodeURIComponent(String(body.round || "")));
      const round = rounds?.[0];
      if (!round || round.status !== "open") return json({ error: "round" }, 400, origin);
      // いつでも受験の回（supabase/exam_ondemand.sql）は、その日の終わり（apply_until）を過ぎたら申し込めない
      if (round.apply_until && Date.now() > Date.parse(round.apply_until)) return json({ error: "closed" }, 409, origin);
      const back = typeof body.back === "string" && ALLOWED.some((a) => body.back.startsWith(a + "/")) ? body.back : SITE + "my/exams/";

      // 同じ回に、もう申し込んで支払いが済んでいれば、二重に払わせない
      const mine = await rest(`exam_entries?select=*&user_id=eq.${user.id}&round_id=eq.${round.id}`);
      let entry = mine?.[0];
      if (entry && entry.status !== "pending") return json({ error: "already" }, 409, origin);

      // 再受験は、前に受けた日から30日あける（2026-12-12 佐藤さんの決定。問題を覚えるための受け直しを防ぐ）
      const at = round.starts_at ? Date.parse(round.starts_at) : Date.now();
      const since = new Date(at - 30 * 86400000).toISOString();
      const recent = await rest(`exam_sittings?select=finished_at,round_id,exam_rounds!inner(cert)&user_id=eq.${user.id}&exam_rounds.cert=eq.${round.cert}&finished_at=gt.${since}`);
      if (recent?.length) {
        const next = new Date(Math.max(...recent.map((r: { finished_at: string }) => Date.parse(r.finished_at))) + 30 * 86400000);
        return json({ error: "retake", message: `${next.getMonth() + 1}月${next.getDate()}日より後の回にお申し込みください` }, 409, origin);
      }
      if (entry) entry = (await rest("exam_entries?id=eq." + entry.id, { method: "PATCH", body: JSON.stringify({ name, name_en: nameEn, updated_at: new Date().toISOString() }) }))[0];
      else entry = (await rest("exam_entries", { method: "POST", body: JSON.stringify({ user_id: user.id, round_id: round.id, cert: round.cert, name, name_en: nameEn }) }))[0];

      const p = new URLSearchParams({
        mode: "payment",
        "line_items[0][price_data][currency]": "jpy",
        "line_items[0][price_data][unit_amount]": String(round.fee),
        "line_items[0][price_data][product_data][name]": round.title + " 受験料",
        "line_items[0][quantity]": "1",
        success_url: back + "?entry=" + entry.id + "&paid=1",
        cancel_url: back + "?cancel=1",
        client_reference_id: user.id,
        "metadata[user_id]": user.id,
        "metadata[kind]": "exam",
        "metadata[entry_id]": entry.id,
        "metadata[round]": round.id,
        "payment_intent_data[metadata][kind]": "exam",
        "payment_intent_data[metadata][entry_id]": entry.id,
        locale: "ja",
        "custom_text[submit][message]":
          `受験料は${round.fee.toLocaleString("ja-JP")}円（税込）の一回払いです。${round.auto ? "受験コードは、お支払いのあと1時間ほどでメールでお送りします。" + round.window_text + "。合否は提出のあと自動で判定します。" : round.starts_at ? "試験は " + round.window_text + "。受験コードは試験の2日前にメールでお送りします。" : "試験の日程は決まりしだい、メールと学習ページでお知らせします。"}お申し込みにより、[利用規約](${SITE}terms/)と[受験の決まり](${SITE}courses/${round.cert}/exam/#rules)に同意したことになります。`,
      });
      // 紹介パートナーのコード（2026-12-14。supabase/affiliate.sql）。受験料に割引は付けず、報酬だけ。確かめるのは stripe-webhook
      const aff = String(body.aff || "").trim().toUpperCase();
      if (/^[A-Z0-9]{3,20}$/.test(aff)) p.set("metadata[aff]", aff);
      if (user.email) p.set("customer_email", user.email);
      const s = await stripe("checkout/sessions", p);
      await rest("exam_entries?id=eq." + entry.id, { method: "PATCH", body: JSON.stringify({ stripe_session_id: s.id, amount: round.fee }) });
      return json({ url: s.url }, 200, origin);
    }

    if (body.action === "confirm") {
      const rows = await rest(`exam_entries?select=*,exam_rounds(prefix)&id=eq.${encodeURIComponent(String(body.entry || ""))}&user_id=eq.${user.id}`);
      const e = rows?.[0];
      if (!e) return json({ error: "entry" }, 404, origin);
      if (e.status !== "pending" || !e.stripe_session_id) return json({ status: e.status, exam_no: e.exam_no }, 200, origin);
      const s = await stripe("checkout/sessions/" + e.stripe_session_id, undefined, "GET");
      if (s.payment_status !== "paid") return json({ status: "pending" }, 200, origin);
      const examNo = `${e.exam_rounds?.prefix || "X"}-${String(e.seq).padStart(5, "0")}`;
      const up = await rest("exam_entries?id=eq." + e.id + "&status=eq.pending", { method: "PATCH",
        body: JSON.stringify({ status: "paid", exam_no: examNo, amount: s.amount_total, paid_at: new Date().toISOString(), updated_at: new Date().toISOString(),
          email: s.customer_details?.email || user.email || null }) });
      const now = up?.[0] || e;
      return json({ status: now.status, exam_no: now.exam_no }, 200, origin);
    }

    return json({ error: "action" }, 400, origin);
  } catch (e) {
    console.error(e);
    return json({ error: "server", message: String((e as Error).message || e) }, 500, origin);
  }
});
