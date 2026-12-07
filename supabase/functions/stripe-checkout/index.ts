// 会員の申し込み：ログインしている人のために、Stripe の申し込み画面（Checkout）を作って、その URL を返す。
// 必要な秘密の値（Supabase の Edge Functions → Secrets に、利用者が入れる）：STRIPE_SECRET_KEY
// SUPABASE_URL、SUPABASE_ANON_KEY、SUPABASE_SERVICE_ROLE_KEY は Supabase が自動で入れる。
// Supabase の鍵（古い形式の鍵が無いプロジェクトでは、新しい形式の鍵を使う）
const keyOf = (legacy: string, multi: string) => Deno.env.get(legacy) || (() => {
  try { const o = JSON.parse(Deno.env.get(multi) || "{}"); return (o.default || Object.values(o)[0] || "") as string; } catch { return ""; }
})();
const ALLOWED = ["https://spacify-jp.github.io", "http://localhost:8811"];
const PLANS: Record<string, string> = { monthly: "sdb_monthly", yearly: "sdb_yearly" };   // Stripe の価格の検索キー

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
    // 1. ログインしている人を確かめる
    const SB = Deno.env.get("SUPABASE_URL")!, ANON = keyOf("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS"), SR = keyOf("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
    const u = await fetch(SB + "/auth/v1/user", { headers: { Authorization: req.headers.get("Authorization") || "", apikey: ANON } });
    if (!u.ok) return json({ error: "login" }, 401, origin);
    const user = await u.json();

    const { plan, back } = await req.json().catch(() => ({}));
    const lookup = PLANS[plan as string];
    if (!lookup) return json({ error: "plan" }, 400, origin);
    // 戻り先は、このサイトの中だけ
    const base = typeof back === "string" && ALLOWED.some((a) => back.startsWith(a + "/")) ? back : "https://spacify-jp.github.io/sdb-course/my/plan/";

    // 2. すでに会員なら、二重に申し込ませない
    const row = await fetch(SB + "/rest/v1/subscriptions?select=status,stripe_customer_id&user_id=eq." + user.id, {
      headers: { apikey: SR },
    }).then((r) => r.json());
    const cur = Array.isArray(row) ? row[0] : null;
    if (cur && ["active", "trialing", "past_due"].includes(cur.status)) return json({ error: "already" }, 409, origin);

    // 3. 価格を探して、申し込み画面を作る
    const prices = await stripe("prices", new URLSearchParams({ "lookup_keys[]": lookup, active: "true" }), "GET");
    if (!prices.data?.length) throw new Error("価格が見つかりません: " + lookup);
    const p = new URLSearchParams({
      mode: "subscription",
      "line_items[0][price]": prices.data[0].id,
      "line_items[0][quantity]": "1",
      success_url: base + "?done=1",
      cancel_url: base + "?cancel=1",
      client_reference_id: user.id,
      "metadata[user_id]": user.id,
      "subscription_data[metadata][user_id]": user.id,
      locale: "ja",
      "custom_text[submit][message]":
        "お申し込みの日から自動で更新され、更新のたびに同じ金額をお支払いいただきます。解約は学習ページの「会員プラン」からいつでもでき、次の更新日からは請求されません。お申し込みにより、[利用規約](https://spacify-jp.github.io/sdb-course/terms/)と[プライバシーポリシー](https://spacify-jp.github.io/sdb-course/privacy/)に同意したことになります。",
    });
    if (cur?.stripe_customer_id) p.set("customer", cur.stripe_customer_id);
    else if (user.email) p.set("customer_email", user.email);
    const s = await stripe("checkout/sessions", p);
    return json({ url: s.url }, 200, origin);
  } catch (e) {
    console.error(e);
    return json({ error: "server", message: String((e as Error).message || e) }, 500, origin);
  }
});
