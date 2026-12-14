// 紹介パートナー（インフルエンサーのアフィリエイト。2026-12-14。表と決まりは supabase/affiliate.sql）
// ・ログインしたパートナー本人：action=onboard（Stripe の画面で本人確認と銀行口座を登録する）、dashboard（Stripe の送金の画面）、status（登録が済んだか）
// ・1日1回（.github/workflows/affiliate-payout.yml）：action=run。月額の更新の支払いを Stripe の請求書から拾って報酬を記録し、
//   保留の日数を過ぎて返金・異議申し立てのない報酬を、Stripe Connect の送金（transfers）でパートナーの口座へ自動で送る。
// この関数は「JWT の確認」を切って載せる（定期の呼び出しはログインしていないため）。本人はこの中で確かめ、定期の呼び出しは AFFILIATE_CRON_KEY で確かめる。
// 必要な秘密の値：STRIPE_SECRET_KEY、AFFILIATE_CRON_KEY（SUPABASE_* は自動）
const keyOf = (legacy: string, multi: string) => Deno.env.get(legacy) || (() => {
  try { const o = JSON.parse(Deno.env.get(multi) || "{}"); return (o.default || Object.values(o)[0] || "") as string; } catch { return ""; }
})();
const SITE = Deno.env.get("SITE_URL") || "https://satellite-to-decision.com/";
const ALLOWED = ["https://satellite-to-decision.com", "https://www.satellite-to-decision.com", "https://spacify-jp.github.io", "http://localhost:8811"];
const cors = (origin: string) => ({
  "Access-Control-Allow-Origin": ALLOWED.includes(origin) ? origin : ALLOWED[0],
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: unknown, status: number, origin = "") =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });

async function stripe(path: string, params?: URLSearchParams, method = "POST", idem?: string) {
  const key = Deno.env.get("STRIPE_SECRET_KEY");
  if (!key) throw new Error("STRIPE_SECRET_KEY が設定されていません");
  const url = "https://api.stripe.com/v1/" + path + (method === "GET" && params ? "?" + params : "");
  const h: Record<string, string> = { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded", "Stripe-Version": "2024-06-20" };
  if (idem) h["Idempotency-Key"] = idem;
  const r = await fetch(url, { method, headers: h, body: method === "GET" ? undefined : params });
  const data = await r.json();
  if (!r.ok) throw new Error("Stripe: " + (data.error?.message || r.status));
  return data;
}
async function sb(path: string, init: RequestInit = {}) {
  const SB = Deno.env.get("SUPABASE_URL")!, SR = keyOf("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
  const r = await fetch(SB + "/rest/v1/" + path, { ...init, headers: { apikey: SR, Authorization: "Bearer " + SR, "Content-Type": "application/json", ...(init.headers || {}) } });
  if (!r.ok) throw new Error("Supabase: " + r.status + " " + (await r.text()));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

// 送金を受けられるか（本人確認と銀行口座の登録が済んだか）を Stripe に聞いて、表に写す
async function refresh(a: any) {
  if (!a.stripe_account) return false;
  const acct = await stripe("accounts/" + a.stripe_account, undefined, "GET");
  const ready = acct.capabilities?.transfers === "active" && !!acct.payouts_enabled;
  if (ready !== a.payouts_ready) await sb("affiliates?id=eq." + a.id, { method: "PATCH", body: JSON.stringify({ payouts_ready: ready }) });
  return ready;
}

// stripe-webhook の affiliateSale と同じ決まり（Supabase の画面から1ファイルずつ載せられるよう、ここにも置く）
async function affiliateSale(userId: string, source: string, kind: string, course: string | null, amount: number, pi: string | null, charge: string | null, created?: number) {
  const c = (await sb("affiliate_customers?select=affiliate_id,created_at&user_id=eq." + userId))?.[0];
  if (!c) return;
  const a = (await sb("affiliates?select=id,rate_pct,months,active&id=eq." + c.affiliate_id))?.[0];
  if (!a || !a.active) return;
  const st = (await sb("affiliate_settings?select=rate_pct,months,hold_days,intro_rate_pct,intro_months,intro_until&id=eq.1"))?.[0]
    || { rate_pct: 15, months: null, hold_days: 14, intro_rate_pct: 50, intro_months: 3, intro_until: null };
  const months = a.months ?? st.months;
  const paidAt = created ? new Date(created * 1000) : new Date();
  // はじめの期間（2026-12-14 佐藤さん「初めの3ヶ月は50%」）：買った人ごとに最初の支払いから intro_months か月。intro_until があれば制度の開始からの読み
  const introEnd = st.intro_until ? new Date(st.intro_until) : (() => { const d = new Date(c.created_at); d.setMonth(d.getMonth() + Number(st.intro_months || 0)); return d; })();
  const rate = paidAt < introEnd ? Math.max(Number(st.intro_rate_pct), Number(a.rate_pct ?? 0)) : Number(a.rate_pct ?? st.rate_pct);
  if (months === 0) {
    const had = await sb("affiliate_sales?select=id&status=neq.void&user_id=eq." + userId + "&limit=1");
    if (had?.length) return;
  } else if (months != null) {
    const end = new Date(c.created_at); end.setMonth(end.getMonth() + Number(months));
    if (paidAt > end) return;
  }
  const commission = Math.floor(amount * rate / 100);
  if (commission <= 0) return;
  await sb("affiliate_sales?on_conflict=source", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ affiliate_id: a.id, user_id: userId, source, kind, course, amount, rate_pct: rate, commission, payment_intent: pi, charge,
      available_at: new Date(Date.now() + Number(st.hold_days) * 864e5).toISOString() }) });
}

// 1. 紹介で買った人の、月額の支払い（Stripe の請求書）を拾う。有料顧問チャットと法人の契約は対象にしない
async function syncInvoices() {
  let n = 0;
  const custs = await sb("affiliate_customers?select=user_id,created_at") || [];
  for (const c of custs) {
    const subs = await sb("subscriptions?select=stripe_customer_id&stripe_customer_id=not.is.null&user_id=eq." + c.user_id) || [];
    const ids = [...new Set(subs.map((x: any) => x.stripe_customer_id))] as string[];
    const since = Math.floor(new Date(c.created_at).getTime() / 1000) - 3600;
    for (const cus of ids) {
      const inv = await stripe("invoices", new URLSearchParams({ customer: cus, status: "paid", "created[gte]": String(since), limit: "100" }), "GET");
      for (const i of inv.data || []) {
        if (!(i.amount_paid > 0) || !i.subscription) continue;
        const md = i.subscription_details?.metadata || i.lines?.data?.[0]?.metadata || {};
        const lookup: string = i.lines?.data?.[0]?.price?.lookup_key || "";
        const course = md.course || lookup.split("_")[0] || "sdb";
        if (course === "advisor") continue;
        await affiliateSale(c.user_id, "in:" + i.id, "subscription", course, i.amount_paid, typeof i.payment_intent === "string" ? i.payment_intent : null,
          typeof i.charge === "string" ? i.charge : null, i.status_transitions?.paid_at || i.created);
        n++;
      }
    }
  }
  return n;
}

// 2. 保留の日数を過ぎた報酬を送る。返金・異議申し立てがあれば送らない（一部の返金は、残りの額で計算し直す）
async function payout() {
  const affs = await sb("affiliates?select=id,stripe_account,payouts_ready&stripe_account=not.is.null") || [];
  const ready = new Map<number, string>();
  for (const a of affs) { try { if (await refresh(a)) ready.set(a.id, a.stripe_account); } catch (e) { console.error(e); } }
  const due = await sb("affiliate_sales?select=*&status=eq.pending&available_at=lte." + new Date().toISOString() + "&order=id") || [];
  let paid = 0, voided = 0;
  for (const x of due) {
    try {
      let ch = x.charge;
      if (!ch && x.payment_intent) ch = (await stripe("payment_intents/" + x.payment_intent, undefined, "GET")).latest_charge;
      if (!ch) continue;
      const charge = await stripe("charges/" + ch, undefined, "GET");
      const left = charge.amount - (charge.amount_refunded || 0);
      if (charge.disputed || left <= 0 || charge.status !== "succeeded") {
        await sb("affiliate_sales?id=eq." + x.id, { method: "PATCH", body: JSON.stringify({ status: "void", void_reason: charge.disputed ? "disputed" : "refunded", charge: ch }) });
        voided++; continue;
      }
      const commission = Math.min(x.commission, Math.floor(Math.min(x.amount, left) * Number(x.rate_pct) / 100));
      const dest = ready.get(x.affiliate_id);
      if (!dest) { if (!x.charge || commission !== x.commission) await sb("affiliate_sales?id=eq." + x.id, { method: "PATCH", body: JSON.stringify({ charge: ch, commission }) }); continue; }   // 口座の登録が済んだら送る
      if (commission <= 0) { await sb("affiliate_sales?id=eq." + x.id, { method: "PATCH", body: JSON.stringify({ status: "void", void_reason: "refunded", charge: ch }) }); voided++; continue; }
      const t = await stripe("transfers", new URLSearchParams({
        amount: String(commission), currency: "jpy", destination: dest, source_transaction: ch, transfer_group: "aff-" + x.id,
        description: "紹介パートナーの報酬", "metadata[sale]": String(x.id), "metadata[affiliate]": String(x.affiliate_id),
      }), "POST", "aff-sale-" + x.id);
      await sb("affiliate_sales?id=eq." + x.id, { method: "PATCH", body: JSON.stringify({ status: "paid", transfer_id: t.id, paid_at: new Date().toISOString(), charge: ch, commission }) });
      paid++;
    } catch (e) { console.error("sale " + x.id, e); }
  }
  return { paid, voided };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") || "";
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return json({ error: "method" }, 405, origin);
  try {
    const body = await req.json().catch(() => ({}));
    if (body.action === "run") {
      const key = Deno.env.get("AFFILIATE_CRON_KEY");
      if (!key || req.headers.get("x-cron-key") !== key) return json({ error: "key" }, 401);
      const invoices = await syncInvoices();
      const r = await payout();
      return json({ invoices, ...r }, 200);
    }

    // ここから先はパートナー本人
    const SB = Deno.env.get("SUPABASE_URL")!, ANON = keyOf("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS");
    const u = await fetch(SB + "/auth/v1/user", { headers: { Authorization: req.headers.get("Authorization") || "", apikey: ANON } });
    if (!u.ok) return json({ error: "login" }, 401, origin);
    const user = await u.json();
    let a = (await sb("affiliates?select=*&user_id=eq." + user.id))?.[0];
    if (!a && user.email) a = (await sb("affiliates?user_id=is.null&email=eq." + encodeURIComponent(String(user.email).toLowerCase()), { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ user_id: user.id }) }))?.[0];
    if (!a) return json({ error: "not_partner" }, 403, origin);

    if (body.action === "onboard") {
      if (!a.stripe_account) {
        const acct = await stripe("accounts", new URLSearchParams({
          type: "express", country: "JP", email: user.email || a.email, business_type: "individual",
          "capabilities[transfers][requested]": "true",
          "business_profile[mcc]": "7311",                                  // 広告のサービス
          "business_profile[product_description]": "衛星データの講座（satellite-to-decision.com）を SNS などで紹介し、紹介料を受け取る",
          "metadata[affiliate_id]": String(a.id), "metadata[code]": a.code,
        }), "POST", "aff-acct-" + a.id);
        await sb("affiliates?id=eq." + a.id, { method: "PATCH", body: JSON.stringify({ stripe_account: acct.id }) });
        a.stripe_account = acct.id;
      }
      const link = await stripe("account_links", new URLSearchParams({
        account: a.stripe_account, type: "account_onboarding",
        refresh_url: SITE + "my/partner/?again=1", return_url: SITE + "my/partner/?done=1",
      }));
      return json({ url: link.url }, 200, origin);
    }
    if (body.action === "dashboard") {
      if (!a.stripe_account) return json({ error: "no_account" }, 400, origin);
      const l = await stripe("accounts/" + a.stripe_account + "/login_links", new URLSearchParams());
      return json({ url: l.url }, 200, origin);
    }
    if (body.action === "status") return json({ ready: await refresh(a), account: !!a.stripe_account }, 200, origin);
    return json({ error: "action" }, 400, origin);
  } catch (e) {
    console.error(e);
    return json({ error: "server", message: String((e as Error).message || e) }, 500, origin);
  }
});
